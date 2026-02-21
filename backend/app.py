#!/usr/bin/env python3
"""
Enode Backend - Gmail OAuth API Server
Handles OAuth flow and email scanning via Gmail API
"""

import os
import sys
import json
import uuid
import time
import pickle
import re
from datetime import datetime
from urllib.parse import urlparse
from collections import defaultdict
from pathlib import Path

from flask import Flask, request, jsonify, session, redirect, url_for
from flask_cors import CORS
from dotenv import load_dotenv

# Google imports
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import Flow
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

# Load environment variables
load_dotenv()

# Allow OAuth over HTTP for localhost development
os.environ["OAUTHLIB_INSECURE_TRANSPORT"] = "1"

# Configuration
CLIENT_SECRETS_FILE = os.path.join(os.path.dirname(__file__), "client_secret.json")
SCOPES = ["https://www.googleapis.com/auth/gmail.readonly"]
SESSION_DIR = os.path.join(os.path.dirname(__file__), "sessions")
SCANS_DIR = os.path.join(os.path.dirname(__file__), "scans")

# Create directories
os.makedirs(SESSION_DIR, exist_ok=True)
os.makedirs(SCANS_DIR, exist_ok=True)

app = Flask(__name__)
app.secret_key = os.getenv("FLASK_SECRET_KEY", "dev-secret-key-change-in-production")
CORS(
    app,
    supports_credentials=True,
    origins=["http://localhost:5173", "http://localhost:3000"],
)

# In-memory scan tracking
SCAN_SESSIONS = {}


# Gmail API Service Account (will be created per-user after OAuth)
def get_gmail_service(credentials_dict):
    """Create Gmail API service from stored credentials."""
    creds = Credentials.from_authorized_user_info(credentials_dict, SCOPES)
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            return None
    return build("gmail", "v1", credentials=creds)


@app.route("/api/health", methods=["GET"])
def health_check():
    """Health check endpoint."""
    return jsonify({"status": "ok", "timestamp": datetime.now().isoformat()})


@app.route("/auth/login", methods=["GET"])
def login():
    """Initiate OAuth flow."""
    try:
        # Create flow instance
        flow = Flow.from_client_secrets_file(
            CLIENT_SECRETS_FILE,
            scopes=SCOPES,
            redirect_uri=url_for("oauth_callback", _external=True),
        )

        # Generate URL for authorization
        authorization_url, state = flow.authorization_url(
            access_type="offline",
            include_granted_scopes="true",
            prompt="consent",  # Force consent screen to get refresh_token
        )

        # Store state in session
        session["state"] = state

        return jsonify({"auth_url": authorization_url})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/auth/callback", methods=["GET"])
def oauth_callback():
    """Handle OAuth callback from Google."""
    try:
        state = session.get("state")

        flow = Flow.from_client_secrets_file(
            CLIENT_SECRETS_FILE,
            scopes=SCOPES,
            state=state,
            redirect_uri=url_for("oauth_callback", _external=True),
        )

        # Exchange authorization code for credentials
        flow.fetch_token(authorization_response=request.url)
        credentials = flow.credentials

        # Get user email
        service = build("gmail", "v1", credentials=credentials)
        profile = service.users().getProfile(userId="me").execute()
        user_email = profile.get("emailAddress", "unknown")

        # Initialize accounts dict if not exists
        if "accounts" not in session:
            session["accounts"] = {}

        # Store credentials by email (multi-account support)
        session["accounts"][user_email] = {
            "token": credentials.token,
            "refresh_token": credentials.refresh_token,
            "token_uri": credentials.token_uri,
            "client_id": credentials.client_id,
            "client_secret": credentials.client_secret,
            "scopes": credentials.scopes,
        }
        session.modified = True

        # Return HTML that closes the popup and signals success
        return """
        <!DOCTYPE html>
        <html>
        <head><title>Auth Success</title></head>
        <body>
            <script>
                // Signal success to opener and close popup
                if (window.opener) {
                    window.opener.postMessage({type: 'oauth_success'}, '*');
                }
                // Close this window
                window.close();
            </script>
            <p>Authentication successful! You can close this window.</p>
        </body>
        </html>
        """
    except Exception as e:
        error_msg = str(e).replace("'", "\\'")
        return f"""
        <!DOCTYPE html>
        <html>
        <head><title>Auth Error</title></head>
        <body>
            <script>
                if (window.opener) {{
                    window.opener.postMessage({{type: 'oauth_error', message: '{error_msg}'}}, '*');
                }}
                window.close();
            </script>
            <p>Error: {error_msg}</p>
        </body>
        </html>
        """


@app.route("/auth/status", methods=["GET"])
def auth_status():
    """Check authentication status - returns list of connected accounts."""
    accounts = session.get("accounts", {})
    return jsonify({"accounts": list(accounts.keys())})


@app.route("/auth/logout", methods=["POST"])
def logout():
    """Clear all sessions."""
    session.clear()
    return jsonify({"status": "logged_out"})


@app.route("/auth/disconnect/<email>", methods=["POST"])
def disconnect_account(email):
    """Disconnect a specific Gmail account."""
    accounts = session.get("accounts", {})
    if email in accounts:
        del accounts[email]
        session.modified = True
        return jsonify({"status": "disconnected", "email": email})
    return jsonify({"error": "Account not found"}), 404


@app.route("/api/scan", methods=["POST"])
def start_scan():
    """Start scanning a Gmail account."""
    accounts = session.get("accounts", {})
    if not accounts:
        return jsonify({"error": "No accounts connected"}), 401

    try:
        data = request.json or {}
        max_emails = data.get("max_emails", None)
        target_email = data.get("email")
        scan_mode = data.get("scan_mode", "quick")  # "quick" or "full"

        if target_email:
            if target_email not in accounts:
                return jsonify({"error": f"Account {target_email} not found"}), 404
            user_email = target_email
        else:
            user_email = list(accounts.keys())[0]

        credentials = accounts[user_email]

        scan_id = str(uuid.uuid4())

        SCAN_SESSIONS[scan_id] = {
            "status": "pending",
            "progress": 0,
            "total": 0,
            "results": None,
            "error": None,
            "user_email": user_email,
            "scan_mode": scan_mode,
            "started_at": datetime.now().isoformat(),
        }

        import threading

        if scan_mode == "quick":
            thread = threading.Thread(
                target=run_quick_scan, args=(scan_id, credentials)
            )
        else:
            thread = threading.Thread(
                target=run_scan, args=(scan_id, credentials, max_emails)
            )
        thread.daemon = True
        thread.start()

        return jsonify({"scan_id": scan_id, "email": user_email, "scan_mode": scan_mode})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/scan/<scan_id>", methods=["GET"])
def get_scan_status(scan_id):
    """Get scan status."""
    if scan_id not in SCAN_SESSIONS:
        return jsonify({"error": "Scan not found"}), 404

    session_data = SCAN_SESSIONS[scan_id]
    return jsonify(
        {
            "status": session_data["status"],
            "progress": session_data["progress"],
            "total": session_data["total"],
            "error": session_data.get("error"),
        }
    )


@app.route("/api/scan/<scan_id>/results", methods=["GET"])
def get_scan_results(scan_id):
    """Get scan results."""
    if scan_id not in SCAN_SESSIONS:
        return jsonify({"error": "Scan not found"}), 404

    session_data = SCAN_SESSIONS[scan_id]
    if session_data["status"] != "completed":
        return jsonify({"error": "Scan not completed"}), 400

    return jsonify(session_data["results"])


def run_scan(scan_id, credentials_dict, max_emails=None):
    """Run the email scan (called in background thread)."""
    scan_session = SCAN_SESSIONS[scan_id]
    scan_session["status"] = "running"

    try:
        # Create Gmail service
        creds = Credentials.from_authorized_user_info(credentials_dict, SCOPES)
        service = build("gmail", "v1", credentials=creds)

        # Get all message IDs
        print(f"[Scan {scan_id}] Fetching message list...")
        message_ids = []
        page_token = None

        while True:
            results = (
                service.users()
                .messages()
                .list(
                    userId="me",
                    pageToken=page_token,
                    maxResults=500,  # Batch size
                )
                .execute()
            )

            messages = results.get("messages", [])
            message_ids.extend([m["id"] for m in messages])

            if max_emails and len(message_ids) >= max_emails:
                message_ids = message_ids[:max_emails]
                break

            page_token = results.get("nextPageToken")
            if not page_token:
                break

        total = len(message_ids)
        scan_session["total"] = total
        print(f"[Scan {scan_id}] Found {total} messages")

        # Process messages in batches
        from scanner import process_email_batch

        all_results = []

        batch_size = 100
        for i in range(0, total, batch_size):
            batch_ids = message_ids[i : i + batch_size]

            # Fetch full messages in batch
            batch_messages = []
            for msg_id in batch_ids:
                try:
                    msg = (
                        service.users()
                        .messages()
                        .get(userId="me", id=msg_id, format="full")
                        .execute()
                    )
                    batch_messages.append(msg)
                except Exception as e:
                    print(f"Error fetching message {msg_id}: {e}")
                    continue

            # Process batch
            batch_results = process_email_batch(batch_messages)
            all_results.extend(batch_results)

            scan_session["progress"] = min(i + batch_size, total)
            print(f"[Scan {scan_id}] Progress: {scan_session['progress']}/{total}")

        # Aggregate results by domain
        domain_data = aggregate_by_domain(all_results)

        scan_session["results"] = {
            "scan_metadata": {
                "scan_id": scan_id,
                "timestamp": datetime.now().isoformat(),
                "total_emails_processed": total,
                "unique_services_found": len(domain_data),
            },
            "nodes": domain_data,
        }
        scan_session["status"] = "completed"
        print(f"[Scan {scan_id}] Completed. Found {len(domain_data)} services")

    except Exception as e:
        print(f"[Scan {scan_id}] Error: {e}")
        scan_session["status"] = "error"
        scan_session["error"] = str(e)


def run_quick_scan(scan_id, credentials_dict):
    """Run quick scan - only check known service domains."""
    scan_session = SCAN_SESSIONS[scan_id]
    scan_session["status"] = "running"

    try:
        from scanner import quick_scan_services

        creds = Credentials.from_authorized_user_info(credentials_dict, SCOPES)
        service = build("gmail", "v1", credentials=creds)

        scan_session["total"] = 1  # Updated dynamically by callback

        print(f"[QuickScan {scan_id}] Starting service discovery...")

        def progress_callback(current, total):
            scan_session["progress"] = current
            scan_session["total"] = total

        results = quick_scan_services(service, progress_callback=progress_callback)

        scan_session["results"] = {
            "scan_metadata": {
                "scan_id": scan_id,
                "scan_mode": "quick",
                "timestamp": datetime.now().isoformat(),
                "services_checked": len(results),
                "services_found": len(results),
            },
            "nodes": results,
        }
        scan_session["status"] = "completed"
        print(f"[QuickScan {scan_id}] Done. Found {len(results)} services")

    except Exception as e:
        print(f"[QuickScan {scan_id}] Error: {e}")
        scan_session["status"] = "error"
        scan_session["error"] = str(e)


def aggregate_by_domain(email_results):
    """Aggregate email results by domain."""
    domains = defaultdict(
        lambda: {
            "domain": "",
            "confidence_scores": [],
            "detection_methods": set(),
            "first_seen": None,
            "last_seen": None,
            "email_count": 0,
        }
    )

    for result in email_results:
        domain = result.get("domain")
        if not domain:
            continue

        if not domains[domain]["domain"]:
            domains[domain]["domain"] = domain

        domains[domain]["confidence_scores"].append(result.get("confidence", 0.4))
        domains[domain]["detection_methods"].update(result.get("methods", []))
        domains[domain]["email_count"] += 1

        date = result.get("date")
        if date:
            if (
                not domains[domain]["first_seen"]
                or date < domains[domain]["first_seen"]
            ):
                domains[domain]["first_seen"] = date
            if not domains[domain]["last_seen"] or date > domains[domain]["last_seen"]:
                domains[domain]["last_seen"] = date

    # Convert to list format
    result_list = []
    for domain, data in domains.items():
        avg_confidence = sum(data["confidence_scores"]) / len(data["confidence_scores"])
        result_list.append(
            {
                "domain": data["domain"],
                "confidence_score": round(avg_confidence, 2),
                "detection_methods": sorted(list(data["detection_methods"])),
                "first_seen": data["first_seen"],
                "last_seen": data["last_seen"],
                "email_count": data["email_count"],
            }
        )

    # Sort by confidence score descending
    return sorted(result_list, key=lambda x: x["confidence_score"], reverse=True)


if __name__ == "__main__":
    # Check if client_secret.json exists
    if not os.path.exists(CLIENT_SECRETS_FILE):
        print(f"ERROR: {CLIENT_SECRETS_FILE} not found!")
        print(
            "Please download it from Google Cloud Console and place it in the backend directory."
        )
        sys.exit(1)

    print("Starting Enode Backend...")
    print(f"OAuth callback URL: http://localhost:5000/auth/callback")
    app.run(host="0.0.0.0", port=5000, debug=True)

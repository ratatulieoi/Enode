"""
Email Scanner Module - Gmail API Version
Processes Gmail messages and extracts service connections
"""

import re
import base64
from datetime import datetime
from urllib.parse import urlparse
from collections import defaultdict


def extract_domain(from_header):
    """Extract domain from email address."""
    if not from_header:
        return None
    match = re.search(r"<(.+?)>", from_header)
    email_addr = match.group(1) if match else from_header

    if "@" in email_addr:
        domain = email_addr.split("@")[1].strip().lower()
        return domain.replace(">", "").replace("]", "")
    return None


def decode_base64(data):
    """Decode base64url encoded string."""
    try:
        # Add padding if necessary
        padding = 4 - len(data) % 4
        if padding != 4:
            data += "=" * padding
        return base64.urlsafe_b64decode(data).decode("utf-8", errors="ignore")
    except:
        return ""


def get_header(headers, name):
    """Extract header value from Gmail headers."""
    for header in headers:
        if header["name"].lower() == name.lower():
            return header["value"]
    return ""


def extract_body_from_parts(parts):
    """Recursively extract text from message parts."""
    text_content = []

    for part in parts:
        mime_type = part.get("mimeType", "")

        if mime_type == "text/plain":
            body = part.get("body", {})
            if "data" in body:
                text_content.append(decode_base64(body["data"]))
        elif mime_type == "text/html":
            body = part.get("body", {})
            if "data" in body:
                text_content.append(decode_base64(body["data"]))
        elif "parts" in part:
            # Recursively process nested parts
            text_content.extend(extract_body_from_parts(part["parts"]))

    return "\n".join(text_content)


def extract_urls_from_text(text):
    """Extract all URLs from text content."""
    if not text:
        return []

    # Comprehensive URL pattern
    url_pattern = r'http[s]?://[^\s<>"\')\]]+'
    urls = re.findall(url_pattern, text)
    return urls


def get_domain_from_url(url):
    """Extract domain from URL."""
    try:
        parsed = urlparse(url)
        domain = parsed.netloc.lower()
        # Remove www. prefix
        if domain.startswith("www."):
            domain = domain[4:]
        return domain
    except:
        return None


def is_service_indicators(headers, subject, body):
    """Detect service indicators from headers and body."""
    indicators = {
        "list_unsubscribe": False,
        "transactional_keywords": [],
        "bot_sender": False,
        "security_keywords": [],
        "oauth_app": False,
    }

    # 1. List-Unsubscribe header
    list_unsub = get_header(headers, "List-Unsubscribe")
    if list_unsub:
        indicators["list_unsubscribe"] = True

    # 2. Transactional keywords in subject
    transactional_keywords = [
        "verify",
        "verification",
        "code",
        "confirm",
        "confirmation",
        "receipt",
        "invoice",
        "order",
        "payment",
        "billing",
        "charged",
        "subscription",
        "renew",
        "renewal",
        "welcome",
        "registration",
        "reset password",
        "security alert",
        "login",
        "signed in",
        "purchase",
        "transaction",
        "shipping",
        "delivered",
        "tracking",
        "appointment",
        "booking",
        "reservation",
        "ticket",
        "download",
        "activation",
        "activated",
        "setup complete",
    ]

    sub_lower = subject.lower()
    for keyword in transactional_keywords:
        if keyword in sub_lower:
            indicators["transactional_keywords"].append(keyword)

    # 3. Bot/system sender check
    from_header = get_header(headers, "From")
    from_lower = from_header.lower()
    bot_patterns = [
        "no-reply",
        "noreply",
        "donotreply",
        "no_reply",
        "support@",
        "alerts@",
        "notifications@",
        "info@",
        "mailer@",
        "automated@",
        "system@",
        "admin@",
        "team@",
        "hello@",
        "contact@",
        "updates@",
        "marketing@",
        "newsletter@",
        "billing@",
        "accounts@",
    ]

    for pattern in bot_patterns:
        if pattern in from_lower:
            indicators["bot_sender"] = True
            break

    # 4. Security keywords in body
    security_keywords = [
        "login attempt",
        "new device",
        "password changed",
        "2fa",
        "two-factor",
        "authentication",
        "security code",
        "verify your identity",
        "unusual activity",
        "someone logged into",
        "accessed from",
    ]

    if body:
        body_lower = body.lower()
        for keyword in security_keywords:
            if keyword in body_lower:
                indicators["security_keywords"].append(keyword)

    # 5. OAuth/App authorization
    oauth_patterns = [
        "was granted access",
        "authorized to access",
        "app has access",
        "connected to your account",
        "third-party app",
        "oauth",
    ]

    if body:
        body_lower = body.lower()
        for pattern in oauth_patterns:
            if pattern in body_lower:
                indicators["oauth_app"] = True
                break

    return indicators


def calculate_confidence_score(indicators, body_domains_count):
    """Calculate confidence score based on evidence."""
    score = 0.4  # Base score for sender domain

    if indicators["list_unsubscribe"]:
        score += 0.3

    if indicators["transactional_keywords"]:
        score += min(len(indicators["transactional_keywords"]) * 0.1, 0.2)

    if indicators["bot_sender"]:
        score += 0.1

    if indicators["security_keywords"]:
        score += 0.1

    if indicators["oauth_app"]:
        score += 0.1

    if body_domains_count >= 5:
        score += 0.1

    return min(score, 1.0)


def get_detection_methods(indicators):
    """List detection methods that triggered."""
    methods = []
    if indicators["list_unsubscribe"]:
        methods.append("list_unsubscribe_header")
    if indicators["transactional_keywords"]:
        methods.append("transactional_keywords")
    if indicators["bot_sender"]:
        methods.append("bot_sender_pattern")
    if indicators["security_keywords"]:
        methods.append("security_alert")
    if indicators["oauth_app"]:
        methods.append("oauth_authorization")
    return methods


def process_email_batch(messages):
    """Process a batch of Gmail messages and extract service information."""
    results = []

    for msg in messages:
        date_str = None  # Initialize date_str for each message
        try:
            payload = msg.get("payload", {})
            headers = payload.get("headers", [])

            # Extract headers
            from_val = get_header(headers, "From")
            subject_val = get_header(headers, "Subject")
            date_val = get_header(headers, "Date")

            # Extract body
            body = ""
            if "parts" in payload:
                body = extract_body_from_parts(payload["parts"])
            elif "body" in payload and "data" in payload["body"]:
                body = decode_base64(payload["body"]["data"])

            # Extract URLs and domains from body
            urls = extract_urls_from_text(body)
            body_domains = [
                get_domain_from_url(url) for url in urls if get_domain_from_url(url)
            ]
            body_domain_counts = defaultdict(int)
            for d in body_domains:
                body_domain_counts[d] += 1

            # Detect service indicators
            indicators = is_service_indicators(headers, subject_val, body)
            sender_domain = extract_domain(from_val)

            if sender_domain:
                # Parse date
                if date_val:
                    try:
                        # Try to parse various date formats
                        from email.utils import parsedate_to_datetime

                        parsed_date = parsedate_to_datetime(date_val)
                        date_str = parsed_date.isoformat()
                    except:
                        pass

                # Calculate confidence
                confidence = calculate_confidence_score(
                    indicators, body_domain_counts.get(sender_domain, 0)
                )
                methods = get_detection_methods(indicators)

                if body_domain_counts.get(sender_domain, 0) > 0:
                    methods.append("body_links")

                results.append(
                    {
                        "domain": sender_domain,
                        "confidence": confidence,
                        "methods": methods,
                        "date": date_str,
                    }
                )

            # Also add body domains that appear multiple times
            for body_domain, count in body_domain_counts.items():
                if body_domain != sender_domain and count >= 2:
                    confidence = min(0.2 + (count * 0.05), 0.6)
                    body_result = {
                        "domain": body_domain,
                        "confidence": confidence,
                        "methods": ["body_links"],
                    }
                    # Add date if available from sender domain processing
                    if date_str:
                        body_result["date"] = date_str
                    results.append(body_result)

        except Exception as e:
            # Skip messages that can't be processed
            continue

    return results


# Known service domains for quick scan - services users can actually log into
KNOWN_SERVICES = {
    # Social
    'facebookmail.com': 'Facebook', 'facebook.com': 'Facebook',
    'twitter.com': 'Twitter / X', 'x.com': 'Twitter / X',
    'instagram.com': 'Instagram',
    'linkedin.com': 'LinkedIn',
    'pinterest.com': 'Pinterest',
    'tiktok.com': 'TikTok',
    'reddit.com': 'Reddit',
    'discord.com': 'Discord',
    'snapchat.com': 'Snapchat',
    'tumblr.com': 'Tumblr',
    'threads.net': 'Threads',
    # Shopping
    'amazon.com': 'Amazon',
    'ebay.com': 'eBay',
    'etsy.com': 'Etsy',
    'shopify.com': 'Shopify',
    'aliexpress.com': 'AliExpress',
    'walmart.com': 'Walmart',
    'target.com': 'Target',
    'bestbuy.com': 'Best Buy',
    'newegg.com': 'Newegg',
    'tokopedia.com': 'Tokopedia',
    'shopee.co.id': 'Shopee',
    'bukalapak.com': 'Bukalapak',
    'lazada.co.id': 'Lazada',
    'blibli.com': 'Blibli',
    # Finance
    'paypal.com': 'PayPal',
    'stripe.com': 'Stripe',
    'venmo.com': 'Venmo',
    'coinbase.com': 'Coinbase',
    'binance.com': 'Binance',
    'kraken.com': 'Kraken',
    'wise.com': 'Wise',
    'revolut.com': 'Revolut',
    'gopay.co.id': 'GoPay',
    'dana.id': 'DANA',
    'ovo.id': 'OVO',
    # Productivity
    'google.com': 'Google',
    'accounts.google.com': 'Google',
    'microsoft.com': 'Microsoft',
    'notion.so': 'Notion',
    'trello.com': 'Trello',
    'asana.com': 'Asana',
    'monday.com': 'Monday.com',
    'slack.com': 'Slack',
    'zoom.us': 'Zoom',
    'dropbox.com': 'Dropbox',
    'canva.com': 'Canva',
    'figma.com': 'Figma',
    'airtable.com': 'Airtable',
    'clickup.com': 'ClickUp',
    # Developer
    'github.com': 'GitHub',
    'gitlab.com': 'GitLab',
    'bitbucket.org': 'Bitbucket',
    'stackoverflow.com': 'Stack Overflow',
    'vercel.com': 'Vercel',
    'netlify.com': 'Netlify',
    'heroku.com': 'Heroku',
    'docker.com': 'Docker',
    'digitalocean.com': 'DigitalOcean',
    'aws.amazon.com': 'AWS',
    'cloud.google.com': 'Google Cloud',
    'replit.com': 'Replit',
    # Entertainment
    'netflix.com': 'Netflix',
    'youtube.com': 'YouTube',
    'spotify.com': 'Spotify',
    'twitch.tv': 'Twitch',
    'hulu.com': 'Hulu',
    'disneyplus.com': 'Disney+',
    'apple.com': 'Apple',
    'crunchyroll.com': 'Crunchyroll',
    'soundcloud.com': 'SoundCloud',
    # Gaming
    'steampowered.com': 'Steam', 'steamcommunity.com': 'Steam',
    'epicgames.com': 'Epic Games',
    'xbox.com': 'Xbox',
    'playstation.com': 'PlayStation',
    'nintendo.com': 'Nintendo',
    'roblox.com': 'Roblox',
    'ea.com': 'EA',
    'ubisoft.com': 'Ubisoft',
    'battle.net': 'Battle.net',
    'riotgames.com': 'Riot Games',
    # Travel
    'uber.com': 'Uber',
    'lyft.com': 'Lyft',
    'airbnb.com': 'Airbnb',
    'booking.com': 'Booking.com',
    'expedia.com': 'Expedia',
    'grab.com': 'Grab',
    'gojek.com': 'Gojek',
    'traveloka.com': 'Traveloka',
    'tiket.com': 'Tiket.com',
    # Education
    'coursera.org': 'Coursera',
    'udemy.com': 'Udemy',
    'edx.org': 'edX',
    'skillshare.com': 'Skillshare',
    'duolingo.com': 'Duolingo',
    'khanacademy.org': 'Khan Academy',
    # Health
    'myfitnesspal.com': 'MyFitnessPal',
    'strava.com': 'Strava',
    'fitbit.com': 'Fitbit',
    # News / Content
    'medium.com': 'Medium',
    'substack.com': 'Substack',
    # Cloud storage
    'icloud.com': 'iCloud',
    'mega.nz': 'MEGA',
    'mediafire.com': 'MediaFire',
    # Misc services
    'grammarly.com': 'Grammarly',
    'lastpass.com': 'LastPass',
    '1password.com': '1Password',
    'bitwarden.com': 'Bitwarden',
    'proton.me': 'Proton',
    'protonmail.com': 'Proton Mail',
    'cloudflare.com': 'Cloudflare',
    'godaddy.com': 'GoDaddy',
    'namecheap.com': 'Namecheap',
}


def quick_scan_services(service, progress_callback=None):
    """
    Quick scan: find all services by searching for automated/service sender
    patterns (noreply, no-reply, notifications, etc.) and extracting unique
    sender domains. Much more comprehensive than checking a fixed domain list.
    """
    import time

    # Search for emails from automated service accounts
    # These patterns match how services typically send emails
    search_query = (
        "from:(noreply OR no-reply OR noreply OR donotreply OR "
        "notifications OR newsletter OR alerts OR mailer OR "
        "updates OR billing OR accounts OR info OR hello OR "
        "team OR support OR automated OR system OR admin OR "
        "notify OR welcome OR verify OR confirm OR security)"
    )

    sender_domains = {}  # base_domain -> {count, last_seen, raw_from}
    seen_msg_ids = set()
    total_processed = 0

    print(f"[QuickScan] Searching for automated service emails...")

    try:
        page_token = None
        page_num = 0

        while True:
            page_num += 1
            response = (
                service.users()
                .messages()
                .list(
                    userId="me",
                    q=search_query,
                    maxResults=250,
                    pageToken=page_token,
                )
                .execute()
            )

            messages = response.get("messages", [])
            if not messages:
                break

            print(f"[QuickScan] Page {page_num}: {len(messages)} messages to process...")

            for msg_info in messages:
                msg_id = msg_info["id"]
                if msg_id in seen_msg_ids:
                    continue
                seen_msg_ids.add(msg_id)

                try:
                    msg = (
                        service.users()
                        .messages()
                        .get(
                            userId="me",
                            id=msg_id,
                            format="metadata",
                            metadataHeaders=["From", "Date"],
                        )
                        .execute()
                    )

                    headers = msg.get("payload", {}).get("headers", [])
                    from_val = get_header(headers, "From")
                    date_val = get_header(headers, "Date")

                    domain = extract_domain(from_val)
                    if not domain:
                        continue

                    # Get base domain (e.g. mailer.netflix.com -> netflix.com)
                    parts = domain.split(".")
                    # Handle co.id, co.uk etc (3-part TLDs)
                    if len(parts) > 2 and parts[-2] in ("co", "com", "org", "net", "ac"):
                        base_domain = ".".join(parts[-3:]) if len(parts) > 3 else domain
                    else:
                        base_domain = ".".join(parts[-2:]) if len(parts) > 2 else domain

                    # Skip common email providers (those are the user's own email, not a service)
                    skip_domains = {
                        "gmail.com", "googlemail.com", "outlook.com", "hotmail.com",
                        "yahoo.com", "live.com", "icloud.com", "aol.com",
                        "protonmail.com", "mail.com", "yandex.com",
                    }
                    if base_domain in skip_domains:
                        continue

                    if base_domain not in sender_domains:
                        sender_domains[base_domain] = {
                            "count": 0,
                            "last_seen": None,
                        }
                    sender_domains[base_domain]["count"] += 1

                    if date_val:
                        try:
                            from email.utils import parsedate_to_datetime
                            parsed = parsedate_to_datetime(date_val)
                            ds = parsed.isoformat()
                            current = sender_domains[base_domain]["last_seen"]
                            if not current or ds > current:
                                sender_domains[base_domain]["last_seen"] = ds
                        except:
                            pass

                    total_processed += 1
                except Exception as e:
                    continue

            if progress_callback:
                progress_callback(page_num, page_num + 1)

            page_token = response.get("nextPageToken")
            if not page_token:
                break

            # Rate limit protection
            time.sleep(0.1)

    except Exception as e:
        print(f"[QuickScan] Search error: {e}")

    if progress_callback:
        progress_callback(1, 1)  # Mark complete

    # Build results - match against known services for naming
    results = []
    seen_names = set()

    for domain, data in sorted(
        sender_domains.items(), key=lambda x: x[1]["count"], reverse=True
    ):
        # Try to find in KNOWN_SERVICES
        service_name = KNOWN_SERVICES.get(domain)
        if not service_name:
            # Derive name from domain
            name_part = domain.split(".")[0]
            service_name = name_part.replace("-", " ").replace("_", " ").title()

        if service_name in seen_names:
            continue
        seen_names.add(service_name)

        results.append({
            "domain": domain,
            "service_name": service_name,
            "confidence_score": 1.0,
            "detection_methods": ["quick_scan"],
            "first_seen": None,
            "last_seen": data["last_seen"],
            "email_count": data["count"],
        })

    print(
        f"[QuickScan] Complete. {len(results)} services found "
        f"from {total_processed} emails processed, "
        f"{len(sender_domains)} unique domains."
    )
    for r in results:
        print(f"[QuickScan]   ✓ {r['service_name']} ({r['domain']}) — {r['email_count']} emails")

    return results



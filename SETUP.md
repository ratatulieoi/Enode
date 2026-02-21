# Enode - Gmail OAuth Integration

## Setup Instructions

### 1. Google Cloud Project Setup (One-time)

1. Go to https://console.cloud.google.com
2. Create a new project called "Enode Scanner"
3. Enable the Gmail API:
   - Go to "APIs & Services" > "Library"
   - Search for "Gmail API"
   - Click "Enable"

4. Configure OAuth Consent Screen:
   - Go to "APIs & Services" > "OAuth consent screen"
   - Select "External" (or "Internal" if you have Google Workspace)
   - Fill in required fields:
     - App name: Enode
     - User support email: your email
     - Developer contact: your email
   - Click "Save and Continue"
   - On "Scopes" tab, click "Add or Remove Scopes"
   - Search for "Gmail" and select: `.../auth/gmail.readonly`
   - Click "Update" then "Save and Continue"
   - On "Test users" tab, add your Gmail address
   - Click "Save and Continue"

5. Create OAuth 2.0 Credentials:
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "OAuth client ID"
   - Application type: "Web application"
   - Name: "Enode Local"
   - Authorized redirect URIs: `http://localhost:5000/auth/callback`
   - Click "Create"
   - Download the JSON file (click the download icon)
   - Rename it to `client_secret.json`
   - Move it to `digital-identity-mapping-tool/backend/client_secret.json`

### 2. Backend Setup

```bash
cd digital-identity-mapping-tool/backend

# Create virtual environment
python -m venv venv

# Activate virtual environment
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Copy environment file
cp .env.example .env

# Edit .env with your credentials (from Google Cloud Console)
# GOOGLE_CLIENT_ID=your_client_id
# GOOGLE_CLIENT_SECRET=your_client_secret
# FLASK_SECRET_KEY=any_random_string
```

### 3. Frontend Setup

```bash
cd digital-identity-mapping-tool

# Install dependencies
npm install
```

### 4. Running the Application

**Terminal 1 - Backend:**
```bash
cd digital-identity-mapping-tool/backend
source venv/bin/activate
python app.py
```
Backend will start on http://localhost:5000

**Terminal 2 - Frontend:**
```bash
cd digital-identity-mapping-tool
npm run dev
```
Frontend will start on http://localhost:5173

### 5. Using the App

1. Open http://localhost:5173 in your browser
2. Click "Connect Gmail" button
3. Sign in with your Google account
4. Grant readonly Gmail access
5. You'll be redirected back to the app
6. Click "Start Full Scan" in the sidebar
7. Wait for scan to complete (progress bar shows progress)
8. View your 91+ detected services in the graph visualization

## Architecture

- **Backend (Flask)**: Handles OAuth flow, Gmail API integration, email scanning
- **Frontend (React)**: Visualization, user interface, scan progress display
- **Data Flow**: OAuth → Gmail API → Scan → Transform → Visualize

## Features

✅ Gmail OAuth authentication (secure, no password storage)
✅ Full email scan (inbox, sent, spam, trash)
✅ Body content parsing with URL extraction
✅ Confidence scoring (0.2-1.0)
✅ Auto-categorization (social, finance, developer, etc.)
✅ Risk level mapping from confidence
✅ Real-time scan progress
✅ Interactive force-directed graph
✅ Service details with detection methods

## Security Notes

- OAuth tokens stored in Flask session (server-side)
- Readonly Gmail scope (cannot send/modify emails)
- No email content stored on server (processed in memory only)
- 100% local processing (backend runs on your machine)
- User can revoke access anytime via Google Account settings

## Troubleshooting

**"client_secret.json not found"**: 
- Download credentials from Google Cloud Console
- Place file in `backend/client_secret.json`

**"Error: redirect_uri_mismatch"**:
- Check that `http://localhost:5000/auth/callback` is in authorized redirect URIs
- May take a few minutes to propagate after adding

**"This app isn't verified"**:
- Normal for testing
- Click "Advanced" > "Go to Enode (unsafe)"
- Or submit for verification in Google Cloud Console (optional for personal use)

**Scan is slow**:
- First scan processes all emails (could be thousands)
- Subsequent scans will be faster (implementation supports resume)
- Gmail API has rate limits (handled automatically)

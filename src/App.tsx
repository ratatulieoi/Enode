import { useState, useEffect, useCallback, useRef } from 'react';
import { EmailIdentity, ServiceNode, ViewMode, ScanResult } from './types';
import { GraphCanvas } from './components/GraphCanvas';
import { Dashboard } from './components/Dashboard';
import { Sidebar } from './components/Sidebar';
import { categorizeDomain } from './utils/categorizeDomain';
import { confidenceToRiskLevel } from './utils/confidenceToRisk';
import { EMAIL_COLORS } from './data/constants';

const API_URL = 'http://localhost:5000';
let idCounter = 100;

interface ScanStatus {
  status: 'pending' | 'running' | 'completed' | 'error';
  progress: number;
  total: number;
  error?: string;
}

// Storage keys
const STORAGE_KEY_EMAILS = 'enode_emails';
const STORAGE_KEY_SERVICES = 'enode_services';
const STORAGE_KEY_ID_COUNTER = 'enode_id_counter';

// Helper to extract ID number from format like "email-101" or "svc-102-0"
function extractIdNumber(id: string): number {
  const match = id.match(/^(?:email|svc)-(\d+)/);
  return match ? parseInt(match[1], 10) : 0;
}

export function App() {
  // Load initial state from localStorage
  const loadEmails = (): EmailIdentity[] => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_EMAILS);
      const emails = saved ? JSON.parse(saved) : [];
      // Deduplicate by email address
      const seen = new Set<string>();
      return emails.filter((e: EmailIdentity) => {
        if (seen.has(e.email.toLowerCase())) return false;
        seen.add(e.email.toLowerCase());
        return true;
      });
    } catch {
      return [];
    }
  };

  const loadServices = (): ServiceNode[] => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SERVICES);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  };

  // Derive idCounter from loaded data to prevent duplicate IDs
  const loadIdCounter = (emails: EmailIdentity[], services: ServiceNode[]): number => {
    let maxId = 100;

    emails.forEach(e => {
      maxId = Math.max(maxId, extractIdNumber(e.id));
    });

    services.forEach(s => {
      maxId = Math.max(maxId, extractIdNumber(s.id));
    });

    // Also check localStorage counter, take the higher one
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ID_COUNTER);
      if (saved) {
        maxId = Math.max(maxId, parseInt(saved, 10));
      }
    } catch { }

    return maxId;
  };

  // Initialize state
  const initialEmails = loadEmails();
  const initialServices = loadServices();
  idCounter = loadIdCounter(initialEmails, initialServices);

  // Core state
  const [emails, setEmails] = useState<EmailIdentity[]>(initialEmails);
  const [services, setServices] = useState<ServiceNode[]>(initialServices);
  const [viewMode, setViewMode] = useState<ViewMode>('graph');
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null);

  // Auth state - multi-account
  const [connectedAccounts, setConnectedAccounts] = useState<string[]>([]);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  // Scan state
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [scanTotal, setScanTotal] = useState(0);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanTargetEmailId, setScanTargetEmailId] = useState<string | null>(null);
  const [scanningAccount, setScanningAccount] = useState<string | null>(null);

  const scanIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const popupRef = useRef<Window | null>(null);

  // Refs for async callback access (avoids stale closure issues)
  const scanTargetEmailIdRef = useRef<string | null>(null);
  const emailsRef = useRef<EmailIdentity[]>([]);

  // Save to localStorage whenever emails or services change
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_EMAILS, JSON.stringify(emails));
  }, [emails]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_SERVICES, JSON.stringify(services));
    localStorage.setItem(STORAGE_KEY_ID_COUNTER, idCounter.toString());
  }, [services]);

  // Keep refs in sync with state for async callback access
  useEffect(() => {
    scanTargetEmailIdRef.current = scanTargetEmailId;
  }, [scanTargetEmailId]);

  useEffect(() => {
    emailsRef.current = emails;
  }, [emails]);

  // Check auth status on mount
  useEffect(() => {
    checkAuthStatus();
  }, []);

  // Listen for postMessage from OAuth popup
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      // Accept messages from any origin (popup redirects to our backend)
      if (event.data && event.data.type === 'oauth_success') {
        console.log('OAuth success message received from popup');
        checkAuthStatus();
        // Close popup if still open
        if (popupRef.current && !popupRef.current.closed) {
          popupRef.current.close();
        }
      } else if (event.data && event.data.type === 'oauth_error') {
        console.log('OAuth error:', event.data.message);
        setScanError(event.data.message || 'Authentication failed');
        if (popupRef.current && !popupRef.current.closed) {
          popupRef.current.close();
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Fallback: Check URL params for auth callback (in case postMessage fails)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authStatus = params.get('auth');
    if (authStatus === 'success') {
      checkAuthStatus();
      // Clear URL params
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (authStatus === 'error') {
      const message = params.get('message') || 'Authentication failed';
      setScanError(message);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const checkAuthStatus = async () => {
    try {
      const response = await fetch(`${API_URL}/auth/status`, {
        credentials: 'include'
      });
      const data = await response.json();

      const accounts: string[] = data.accounts || [];
      setConnectedAccounts(accounts);

      // Add any new accounts as email identities
      accounts.forEach(email => addEmail(email));

      // Remove email nodes that are no longer authenticated (stale localStorage entries)
      const stale = emailsRef.current.filter(
        e => !accounts.includes(e.email)
      );
      stale.forEach(e => handleRemoveEmail(e.id));
    } catch (error) {
      console.error('Auth check failed:', error);
    } finally {
      setIsCheckingAuth(false);
    }
  };

  const handleGmailConnect = async () => {
    try {
      const response = await fetch(`${API_URL}/auth/login`);
      const data = await response.json();

      if (data.auth_url) {
        // Open OAuth in popup window
        const width = 500;
        const height = 600;
        const left = window.screenX + (window.outerWidth - width) / 2;
        const top = window.screenY + (window.outerHeight - height) / 2;

        popupRef.current = window.open(
          data.auth_url,
          'Gmail OAuth',
          `width=${width},height=${height},left=${left},top=${top}`
        );

        if (popupRef.current) {
          // Note: We rely on postMessage from popup for auth detection
          // The popup.closed check is blocked by Cross-Origin-Opener-Policy
          // postMessage handler is set up in the useEffect above
          console.log('OAuth popup opened. Waiting for authentication...');
        }
      } else if (data.error) {
        setScanError(data.error);
      }
    } catch (error) {
      setScanError('Failed to initiate OAuth flow');
    }
  };

  const handleLogout = async () => {
    try {
      await fetch(`${API_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include'
      });
      setConnectedAccounts([]);
      setEmails([]);
      setServices([]);
      localStorage.removeItem(STORAGE_KEY_EMAILS);
      localStorage.removeItem(STORAGE_KEY_SERVICES);
      localStorage.removeItem(STORAGE_KEY_ID_COUNTER);
      idCounter = 100;
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };

  const handleDisconnectAccount = async (email: string) => {
    try {
      const response = await fetch(`${API_URL}/auth/disconnect/${encodeURIComponent(email)}`, {
        method: 'POST',
        credentials: 'include'
      });

      if (response.ok) {
        setConnectedAccounts(prev => prev.filter(e => e !== email));

        // Find and remove the email identity
        const emailIdentity = emails.find(e => e.email === email);
        if (emailIdentity) {
          handleRemoveEmail(emailIdentity.id);
        }
      }
    } catch (error) {
      console.error('Disconnect failed:', error);
    }
  };

  const startScan = async (targetEmailId?: string, accountEmail?: string, scanMode: 'quick' | 'full' = 'quick') => {
    if (connectedAccounts.length === 0) {
      setScanError('Please connect Gmail first');
      return;
    }

    const emailId = targetEmailId || selectedEmailId;
    if (!emailId) {
      setScanError('No email selected');
      return;
    }

    // Find the account email to scan
    const targetEmail = emails.find(e => e.id === emailId);
    const emailToScan = accountEmail || targetEmail?.email || connectedAccounts[0];

    if (!connectedAccounts.includes(emailToScan)) {
      setScanError('Account not connected');
      return;
    }

    setScanTargetEmailId(emailId);
    setScanningAccount(emailToScan);
    setIsScanning(true);
    setScanProgress(0);
    setScanTotal(0);
    setScanError(null);

    try {
      const response = await fetch(`${API_URL}/api/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: emailToScan, scan_mode: scanMode })
      });

      const data = await response.json();

      if (data.error) {
        setScanError(data.error);
        setIsScanning(false);
        setScanningAccount(null);
        return;
      }

      const scanId = data.scan_id;

      // Start polling for progress
      scanIntervalRef.current = setInterval(async () => {
        try {
          const statusRes = await fetch(`${API_URL}/api/scan/${scanId}`, {
            credentials: 'include'
          });
          const statusData: ScanStatus = await statusRes.json();

          setScanProgress(statusData.progress);
          setScanTotal(statusData.total);

          if (statusData.status === 'completed') {
            if (scanIntervalRef.current) {
              clearInterval(scanIntervalRef.current);
            }
            // Fetch results
            const resultsRes = await fetch(`${API_URL}/api/scan/${scanId}/results`, {
              credentials: 'include'
            });
            const resultsData = await resultsRes.json();

            console.log('[Enode] Scan completed, received', resultsData.nodes?.length || 0, 'nodes');

            if (resultsData.nodes && resultsData.nodes.length > 0) {
              importScanResults(resultsData.nodes);
            }
            setIsScanning(false);
            setScanTargetEmailId(null);
            setScanningAccount(null);
          } else if (statusData.status === 'error') {
            if (scanIntervalRef.current) {
              clearInterval(scanIntervalRef.current);
            }
            setScanError(statusData.error || 'Scan failed');
            setIsScanning(false);
            setScanTargetEmailId(null);
            setScanningAccount(null);
          }
        } catch (error) {
          console.error('Polling error:', error);
        }
      }, 1000);

    } catch (error) {
      setScanError('Failed to start scan');
      setIsScanning(false);
      setScanningAccount(null);
    }
  };

  const importScanResults = useCallback((nodes: ScanResult[]) => {
    // Use refs to avoid stale closure issues in async callback
    const targetId = scanTargetEmailIdRef.current;
    const emailList = emailsRef.current;

    const targetEmail = targetId
      ? emailList.find(e => e.id === targetId)
      : null;

    if (!targetEmail) {
      console.warn('[Enode] importScanResults: target email not found', { targetId, emailCount: emailList.length });
      return;
    }

    console.log('[Enode] importScanResults: importing', nodes.length, 'services for', targetEmail.email);

    // Transform scan results to ServiceNode format
    const newServices: ServiceNode[] = nodes.map((node, index) => {
      const id = `svc-${++idCounter}-${index}`;
      const category = categorizeDomain(node.domain);
      const riskLevel = confidenceToRiskLevel(node.confidence_score);

      // Use service_name from quick scan, or derive from domain
      const name = (node as any).service_name || node.domain
        .replace(/^www\./, '')
        .split('.')[0]
        .replace(/-/g, ' ')
        .replace(/\b\w/g, l => l.toUpperCase());

      return {
        id,
        name: name || node.domain,
        domain: node.domain,
        category,
        emailIds: [targetEmail.id],
        source: 'email',
        lastSeen: node.last_seen ? node.last_seen.split('T')[0] : undefined,
        riskLevel,
        confidenceScore: node.confidence_score,
        detectionMethods: node.detection_methods,
        firstSeen: node.first_seen ? node.first_seen.split('T')[0] : undefined,
        emailCount: node.email_count
      };
    });

    setServices(prev => [...prev, ...newServices]);
  }, []);

  const addEmail = useCallback((email: string): EmailIdentity | null => {
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) return null;

    let addedEmail: EmailIdentity | null = null;

    setEmails(prev => {
      // Check if already exists
      if (prev.find(e => e.email.toLowerCase() === trimmedEmail)) return prev;

      // Generate ID only when we're actually adding
      const id = `email-${++idCounter}`;
      const colorIdx = Math.floor(Math.random() * EMAIL_COLORS.length);
      addedEmail = { id, email: trimmedEmail, color: EMAIL_COLORS[colorIdx] };

      return [...prev, addedEmail!];
    });

    return addedEmail;
  }, []);

  const handleRemoveEmail = useCallback((id: string) => {
    setEmails((prev) => prev.filter((e) => e.id !== id));
    setServices((prev) =>
      prev.map((s) => ({
        ...s,
        emailIds: s.emailIds.filter((eid) => eid !== id),
      })).filter((s) => s.emailIds.length > 0)
    );
    setSelectedEmailId(null);
  }, []);

  const handleRemoveService = useCallback((id: string) => {
    setServices((prev) => prev.filter((s) => s.id !== id));
    setSelectedServiceId(null);
  }, []);

  const handleSelectService = useCallback((id: string) => {
    setSelectedServiceId(id);
    setSelectedEmailId(null);
  }, []);

  const handleSelectEmail = useCallback((id: string) => {
    setSelectedEmailId(id);
    setSelectedServiceId(null);
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedServiceId(null);
    setSelectedEmailId(null);
  }, []);

  // Cleanup interval on unmount
  useEffect(() => {
    return () => {
      if (scanIntervalRef.current) {
        clearInterval(scanIntervalRef.current);
      }
    };
  }, []);

  return (
    <div className="flex h-screen bg-slate-950 text-slate-200 overflow-hidden">
      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <div className="h-12 bg-slate-900/80 border-b border-slate-800 flex items-center px-4 gap-4 flex-shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-[10px] font-bold">
              E
            </div>
            <span className="text-sm font-bold text-white tracking-wider">ENODE</span>
            <span className="text-[10px] text-slate-500 hidden sm:inline">Digital Identity Mapper</span>
          </div>

          <div className="flex-1" />

          {/* Auth Status */}
          <div className="flex items-center gap-3">
            {isCheckingAuth ? (
              <span className="text-xs text-slate-500">Checking auth...</span>
            ) : connectedAccounts.length > 0 ? (
              <span className="text-xs text-emerald-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                {connectedAccounts.length} account{connectedAccounts.length !== 1 ? 's' : ''} connected
              </span>
            ) : (
              <button
                onClick={handleGmailConnect}
                className="bg-white text-slate-900 text-xs px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors font-medium"
              >
                Connect Gmail
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5">
              {emails.length} identit{emails.length !== 1 ? 'ies' : 'y'}
              <button
                onClick={handleGmailConnect}
                className="w-4 h-4 rounded bg-slate-700 hover:bg-slate-600 flex items-center justify-center text-slate-300 text-[10px] transition-colors"
                title="Connect Gmail account"
              >
                +
              </button>
            </span>
            <span className="text-slate-700">|</span>
            <span>{services.length} services</span>
            <span className="text-slate-700">|</span>
            <span>{services.reduce((a, s) => a + s.emailIds.length, 0)} connections</span>
          </div>
        </div>

        {/* Scan Error Display */}
        {scanError && (
          <div className="bg-red-900/50 border-b border-red-800 px-4 py-2">
            <p className="text-xs text-red-200">Error: {scanError}</p>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 min-h-0">
          {viewMode === 'graph' ? (
            <GraphCanvas
              emails={emails}
              services={services}
              onSelectService={handleSelectService}
              onSelectEmail={handleSelectEmail}
              isConnected={connectedAccounts.length > 0}
              isScanning={isScanning}
              scanProgress={scanProgress}
              scanTotal={scanTotal}
              onScan={startScan}
              scanningAccount={scanningAccount}
              scanningEmailId={scanTargetEmailId}
            />
          ) : (
            <Dashboard
              emails={emails}
              services={services}
              connectedAccounts={connectedAccounts}
              onFullScan={(emailId, accountEmail) => startScan(emailId, accountEmail, 'full')}
              isScanning={isScanning}
              scanProgress={scanProgress}
              scanTotal={scanTotal}
            />
          )}
        </div>
      </div>

      {/* Sidebar */}
      <Sidebar
        emails={emails}
        services={services}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        onRemoveEmail={handleRemoveEmail}
        onRemoveService={handleRemoveService}
        selectedServiceId={selectedServiceId}
        selectedEmailId={selectedEmailId}
        onClearSelection={handleClearSelection}
        connectedAccounts={connectedAccounts}
        isScanning={isScanning}
        scanProgress={scanProgress}
        scanTotal={scanTotal}
        onScan={startScan}
        onConnect={handleGmailConnect}
        onDisconnectAccount={handleDisconnectAccount}
        onLogoutAll={handleLogout}
        scanningAccount={scanningAccount}
      />
    </div>
  );
}

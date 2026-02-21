import { useState, useEffect } from 'react';
import { EmailIdentity, ServiceNode, ViewMode } from '../types';
import { CATEGORY_ICONS, CATEGORY_COLORS, RISK_COLORS } from '../data/constants';

interface Props {
  emails: EmailIdentity[];
  services: ServiceNode[];
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  onRemoveEmail: (id: string) => void;
  onRemoveService: (id: string) => void;
  selectedServiceId: string | null;
  selectedEmailId: string | null;
  onClearSelection: () => void;
  connectedAccounts: string[];
  isScanning: boolean;
  scanProgress: number;
  scanTotal: number;
  onScan: (emailId?: string, accountEmail?: string) => void;
  onConnect: () => void;
  onDisconnectAccount: (email: string) => void;
  onLogoutAll: () => void;
  scanningAccount: string | null;
}

type SidebarTab = 'overview' | 'info' | 'detail';

export function Sidebar({
  emails,
  services,
  viewMode,
  onViewModeChange,
  onRemoveEmail,
  onRemoveService,
  selectedServiceId,
  selectedEmailId,
  onClearSelection,
  connectedAccounts,
  isScanning,
  scanProgress,
  scanTotal,
  onScan,
  onConnect,
  onDisconnectAccount,
  onLogoutAll,
  scanningAccount,
}: Props) {
  const [tab, setTab] = useState<SidebarTab>('overview');

  const selectedService = selectedServiceId ? services.find((s) => s.id === selectedServiceId) : null;
  const selectedEmail = selectedEmailId ? emails.find((e) => e.id === selectedEmailId) : null;

  useEffect(() => {
    if ((selectedService || selectedEmail) && tab !== 'overview') {
      setTab('overview');
    }
  }, [selectedService, selectedEmail, tab]);

  const showDetail = (selectedService || selectedEmail) && tab !== 'info';

  return (
    <div className="w-80 bg-slate-900 border-l border-slate-800 flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-slate-800">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-sm font-bold">
            E
          </div>
          <div>
            <h1 className="text-sm font-bold text-white tracking-wide">ENODE</h1>
            <p className="text-[10px] text-slate-500 tracking-wider uppercase">Identity Mapper</p>
          </div>
          <div className="ml-auto flex items-center gap-1 text-[9px] text-emerald-400 bg-emerald-400/10 px-2 py-1 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            LOCAL
          </div>
        </div>

        {/* View Mode Toggle */}
        <div className="flex bg-slate-800 rounded-lg p-0.5">
          <button
            onClick={() => onViewModeChange('graph')}
            className={`flex-1 text-xs py-1.5 rounded-md transition-colors ${viewMode === 'graph' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-300'
              }`}
          >
            Graph
          </button>
          <button
            onClick={() => onViewModeChange('dashboard')}
            className={`flex-1 text-xs py-1.5 rounded-md transition-colors ${viewMode === 'dashboard' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-300'
              }`}
          >
            Dashboard
          </button>
        </div>
      </div>

      {/* Tab Nav */}
      <div className="flex border-b border-slate-800">
        {(['overview', 'info'] as SidebarTab[]).map((t) => (
          <button
            key={t}
            onClick={() => { setTab(t); onClearSelection(); }}
            className={`flex-1 text-[11px] py-2.5 capitalize transition-colors border-b-2 ${tab === t ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-slate-500 hover:text-slate-300'
              }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {showDetail && selectedService && (
          <ServiceDetail
            service={selectedService}
            emails={emails}
            onClose={onClearSelection}
          />
        )}

        {showDetail && selectedEmail && !selectedService && (
          <EmailDetail
            email={selectedEmail}
            services={services}
            onClose={onClearSelection}
            onRemove={() => { onRemoveEmail(selectedEmail.id); onClearSelection(); }}
          />
        )}

        {!showDetail && tab === 'overview' && (
          <div className="p-4 space-y-4">
            {/* Gmail Accounts */}
            <div className="bg-slate-800/50 rounded-lg p-3 border border-slate-700/30">
              <h3 className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-2">
                Gmail Accounts
              </h3>
              {connectedAccounts.length > 0 ? (
                <div className="space-y-3">
                  {/* Connected Accounts List */}
                  <div className="space-y-1.5">
                    {connectedAccounts.map((accountEmail) => {
                      const emailIdentity = emails.find(e => e.email === accountEmail);
                      const connectedCount = emailIdentity
                        ? services.filter(s => s.emailIds.includes(emailIdentity.id)).length
                        : 0;
                      const isBeingScanned = scanningAccount === accountEmail;

                      return (
                        <div
                          key={accountEmail}
                          className="bg-slate-800/50 rounded-lg p-2 border border-slate-700/30 hover:border-slate-600/50 transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 flex-shrink-0" />
                            <span className="text-[11px] text-slate-300 truncate flex-1">{accountEmail}</span>
                            {isBeingScanned && (
                              <span className="text-[9px] text-indigo-400 animate-pulse">scanning...</span>
                            )}
                            <button
                              onClick={() => onDisconnectAccount(accountEmail)}
                              className="text-slate-600 hover:text-red-400 transition-all text-[10px]"
                              title="Disconnect account"
                            >
                              ✕
                            </button>
                          </div>
                          {emailIdentity && (
                            <div className="flex items-center justify-between mt-1.5 pt-1.5 border-t border-slate-700/20">
                              <span className="text-[9px] text-slate-500">{connectedCount} services</span>
                              {connectedCount === 0 && (
                                <button
                                  onClick={() => onScan(emailIdentity.id, accountEmail)}
                                  disabled={isScanning}
                                  className="text-[9px] text-indigo-400 hover:text-indigo-300 disabled:text-slate-600 disabled:cursor-not-allowed"
                                >
                                  Scan
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Add Account Button */}
                  <button
                    onClick={onConnect}
                    disabled={isScanning}
                    className="w-full bg-slate-700/50 hover:bg-slate-700 text-slate-300 text-xs py-2 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    <span>+</span>
                    <span>Add Account</span>
                  </button>

                  {/* Disconnect All */}
                  <button
                    onClick={onLogoutAll}
                    className="w-full text-[10px] text-slate-500 hover:text-red-400 transition-colors"
                  >
                    Disconnect All
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-[11px] text-slate-400">Connect your Gmail to scan for services</p>
                  <button
                    onClick={onConnect}
                    className="w-full bg-white text-slate-900 text-xs py-2 rounded-lg hover:bg-slate-100 transition-colors font-medium"
                  >
                    Connect Gmail
                  </button>
                </div>
              )}
            </div>

            {/* Services List */}
            <div>
              <h3 className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-2">
                Services ({services.length})
              </h3>
              <div className="space-y-1">
                {services.map((svc) => (
                  <div
                    key={svc.id}
                    className="flex items-center gap-2 py-1.5 px-2 rounded-md hover:bg-slate-800/50 transition-colors cursor-pointer group"
                  >
                    <span className="text-xs">{CATEGORY_ICONS[svc.category]}</span>
                    <span className="text-xs text-slate-300 flex-1 truncate">{svc.name}</span>
                    <span
                      className="w-2 h-2 rounded-full flex-shrink-0"
                      style={{ backgroundColor: RISK_COLORS[svc.riskLevel] }}
                      title={`Risk: ${svc.riskLevel}`}
                    />
                    <button
                      onClick={() => onRemoveService(svc.id)}
                      className="text-slate-600 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all text-[10px]"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'info' && (
          <div className="p-4 space-y-4">
            {/* About Section */}
            <div className="bg-slate-800/50 rounded-lg p-4 border border-slate-700/30">
              <h3 className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-3">
                About Enode
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed mb-3">
                Enode maps your digital identity by analyzing your Gmail account to discover all services connected to your email address.
              </p>
              <div className="text-[10px] text-slate-500 space-y-1.5">
                <p className="flex items-center gap-2">
                  <span className="text-emerald-400">✓</span>
                  100% local processing - credentials never leave your device
                </p>
                <p className="flex items-center gap-2">
                  <span className="text-emerald-400">✓</span>
                  Scans inbox, sent, spam, and trash folders
                </p>
                <p className="flex items-center gap-2">
                  <span className="text-emerald-400">✓</span>
                  Detects newsletters, subscriptions, and login alerts
                </p>
                <p className="flex items-center gap-2">
                  <span className="text-emerald-400">✓</span>
                  Calculates confidence scores for each service
                </p>
              </div>
            </div>

            {/* How It Works */}
            <div className="bg-slate-800/50 rounded-lg p-4 border border-slate-700/30">
              <h3 className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-3">
                How Scanning Works
              </h3>
              <div className="space-y-3 text-[11px] text-slate-400">
                <div className="flex gap-3">
                  <span className="text-indigo-400 font-bold">1</span>
                  <p>Click on your Gmail identity in the graph</p>
                </div>
                <div className="flex gap-3">
                  <span className="text-indigo-400 font-bold">2</span>
                  <p>Press the Scan button to analyze your emails</p>
                </div>
                <div className="flex gap-3">
                  <span className="text-indigo-400 font-bold">3</span>
                  <p>Enode extracts domains and identifies services</p>
                </div>
                <div className="flex gap-3">
                  <span className="text-indigo-400 font-bold">4</span>
                  <p>View your digital identity map in the graph</p>
                </div>
              </div>
            </div>

            {/* Graph Controls */}
            <div className="bg-slate-800/50 rounded-lg p-4 border border-slate-700/30">
              <h3 className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-3">
                Graph Controls
              </h3>
              <div className="space-y-2 text-[11px] text-slate-400">
                <div className="flex items-center gap-2">
                  <span className="text-indigo-400 w-16">Click</span>
                  <p>Select node / zoom to email</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-indigo-400 w-16">Drag</span>
                  <p>Reposition nodes</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-indigo-400 w-16">Scroll</span>
                  <p>Zoom in/out</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-indigo-400 w-16">Right-click</span>
                  <p>Pan the view</p>
                </div>
              </div>
            </div>

            {/* Current Stats */}
            <div className="bg-slate-800/30 rounded-lg p-3 border border-slate-700/20">
              <h4 className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-2">
                Current Data
              </h4>
              <div className="space-y-1 text-[11px] text-slate-400">
                <p>{services.length} services detected</p>
                <p>{emails.length} email identity{emails.length !== 1 ? 'ies' : 'y'}</p>
                <p>{services.reduce((a, s) => a + s.emailIds.length, 0)} total connections</p>
              </div>
            </div>

            {/* Scan Progress (if active) */}
            {isScanning && (
              <div className="bg-indigo-900/20 rounded-lg p-4 border border-indigo-700/30">
                <h4 className="text-[10px] uppercase tracking-wider text-indigo-400 font-semibold mb-3">
                  Scanning in Progress
                </h4>
                <div className="flex items-center justify-center py-2">
                  <CircularProgress
                    progress={scanTotal > 0 ? (scanProgress / scanTotal) * 100 : 0}
                    size={48}
                    strokeWidth={3}
                  />
                </div>
                <p className="text-[10px] text-center text-slate-400 mt-2">
                  Analyzing emails... {scanProgress} / {scanTotal}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="p-3 border-t border-slate-800 text-center">
        <p className="text-[9px] text-slate-600">
          {connectedAccounts.length > 0
            ? `${connectedAccounts.length} Gmail account${connectedAccounts.length !== 1 ? 's' : ''} connected`
            : 'Connect Gmail to scan your account'}
        </p>
      </div>
    </div>
  );
}

function ServiceDetail({
  service,
  emails,
  onClose,
}: {
  service: ServiceNode;
  emails: EmailIdentity[];
  onClose: () => void;
}) {
  const connectedEmails = emails.filter((e) => service.emailIds.includes(e.id));

  const getVisitUrl = () => {
    if (service.domain) {
      return `https://${service.domain}`;
    }

    const nameLower = service.name.toLowerCase().replace(/\s+/g, '');
    const knownDomains: Record<string, string> = {
      'google': 'google.com',
      'facebook': 'facebook.com',
      'twitter': 'twitter.com',
      'amazon': 'amazon.com',
      'netflix': 'netflix.com',
      'github': 'github.com',
      'linkedin': 'linkedin.com',
      'slack': 'slack.com',
      'stripe': 'stripe.com',
      'spotify': 'spotify.com',
      'notion': 'notion.so',
      'paypal': 'paypal.com',
      'instagram': 'instagram.com',
      'dropbox': 'dropbox.com',
      'uber': 'uber.com',
      'airbnb': 'airbnb.com',
      'reddit': 'reddit.com',
      'discord': 'discord.com',
      'figma': 'figma.com',
      'coinbase': 'coinbase.com',
      'steam': 'store.steampowered.com',
      'coursera': 'coursera.org',
      'medium': 'medium.com',
      'twitch': 'twitch.tv',
      'adobe': 'adobe.com',
      'zoom': 'zoom.us',
      'ebay': 'ebay.com',
      'etsy': 'etsy.com',
      'pinterest': 'pinterest.com',
      'tiktok': 'tiktok.com',
      'binance': 'binance.com',
      'myfitnesspal': 'myfitnesspal.com',
    };

    for (const [key, domain] of Object.entries(knownDomains)) {
      if (nameLower.includes(key)) {
        return `https://${domain}`;
      }
    }

    return `https://${nameLower}.com`;
  };

  const visitUrl = getVisitUrl();

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center gap-2">
        <button onClick={onClose} className="text-slate-500 hover:text-slate-300 text-xs">← Back</button>
      </div>

      <div className="bg-slate-800/50 rounded-xl border border-slate-700/40 p-4">
        <div className="flex items-center gap-3 mb-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center text-lg"
            style={{ backgroundColor: CATEGORY_COLORS[service.category] + '25', border: `1px solid ${CATEGORY_COLORS[service.category]}50` }}
          >
            {CATEGORY_ICONS[service.category]}
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-semibold text-white truncate">{service.name}</h3>
            <p className="text-[10px] text-slate-400 capitalize">{service.category}</p>
          </div>
        </div>

        <div className="space-y-3">
          <DetailRow label="Risk Level">
            <span
              className="text-xs font-medium capitalize px-2 py-0.5 rounded-full"
              style={{
                color: RISK_COLORS[service.riskLevel],
                backgroundColor: RISK_COLORS[service.riskLevel] + '20',
              }}
            >
              {service.riskLevel}
            </span>
          </DetailRow>

          {service.confidenceScore !== undefined && (
            <DetailRow label="Confidence Score">
              <span className="text-xs text-slate-300">{Math.round(service.confidenceScore * 100)}%</span>
            </DetailRow>
          )}

          {service.detectionMethods && service.detectionMethods.length > 0 && (
            <DetailRow label="Detection Methods">
              <div className="flex flex-wrap gap-1">
                {service.detectionMethods.map((method) => (
                  <span key={method} className="text-[9px] bg-slate-700/50 px-1.5 py-0.5 rounded text-slate-400">
                    {method.replace(/_/g, ' ')}
                  </span>
                ))}
              </div>
            </DetailRow>
          )}

          {service.emailCount !== undefined && (
            <DetailRow label="Email Count">
              <span className="text-xs text-slate-300">{service.emailCount} emails</span>
            </DetailRow>
          )}

          <DetailRow label="Last Seen">
            <span className="text-xs text-slate-300">{service.lastSeen || 'Unknown'}</span>
          </DetailRow>

          <DetailRow label="Connected Identities">
            <div className="space-y-1">
              {connectedEmails.map((e) => (
                <div key={e.id} className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full" style={{ backgroundColor: e.color }} />
                  <span className="text-[11px] text-slate-300">{e.email}</span>
                </div>
              ))}
            </div>
          </DetailRow>
        </div>
      </div>

      <a
        href={visitUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="block w-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs py-2.5 rounded-lg text-center font-medium transition-colors"
      >
        Visit Site
      </a>
    </div>
  );
}

function EmailDetail({
  email,
  services,
  onClose,
  onRemove,
}: {
  email: EmailIdentity;
  services: ServiceNode[];
  onClose: () => void;
  onRemove: () => void;
}) {
  const connected = services.filter((s) => s.emailIds.includes(email.id));

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center gap-2">
        <button onClick={onClose} className="text-slate-500 hover:text-slate-300 text-xs">← Back</button>
      </div>

      <div className="bg-slate-800/50 rounded-xl border border-slate-700/40 p-4">
        <div className="flex items-center gap-3 mb-4">
          <div
            className="w-10 h-10 rounded-full flex items-center justify-center text-lg"
            style={{ backgroundColor: email.color + '30', border: `2px solid ${email.color}` }}
          >
            ✉️
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-semibold text-white truncate">{email.email}</h3>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] text-slate-400">{connected.length} connected services</p>
              <button
                onClick={onRemove}
                className="text-red-400 hover:text-red-300 text-[10px] hover:underline flex-shrink-0"
              >
                Remove
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-1">
          {connected.map((svc) => (
            <div key={svc.id} className="flex items-center gap-2 py-1.5 px-2 rounded-md bg-slate-800/30">
              <span className="text-xs">{CATEGORY_ICONS[svc.category]}</span>
              <span className="text-xs text-slate-300 flex-1">{svc.name}</span>
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: RISK_COLORS[svc.riskLevel] }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-slate-500 font-medium mb-1">{label}</div>
      {children}
    </div>
  );
}

function CircularProgress({
  progress,
  size = 40,
  strokeWidth = 3
}: {
  progress: number;
  size?: number;
  strokeWidth?: number;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const strokeDashoffset = circumference - (progress / 100) * circumference;
  const percentage = Math.round(progress);

  return (
    <div
      className="relative inline-flex items-center justify-center transition-transform duration-200 ease-out active:scale-95"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        className="transform -rotate-90"
      >
        {/* Background circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#1e293b"
          strokeWidth={strokeWidth}
        />
        {/* Progress circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#6366f1"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className="transition-all duration-300"
        />
      </svg>
      {/* Percentage text */}
      <span className="absolute text-[10px] font-semibold text-white">
        {percentage}%
      </span>
    </div>
  );
}

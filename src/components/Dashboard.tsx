import { EmailIdentity, ServiceNode } from '../types';
import { CATEGORY_ICONS, CATEGORY_COLORS, RISK_COLORS } from '../data/constants';

interface Props {
  emails: EmailIdentity[];
  services: ServiceNode[];
  connectedAccounts: string[];
  onFullScan: (emailId: string, accountEmail: string) => void;
  isScanning: boolean;
  scanProgress: number;
  scanTotal: number;
}

export function Dashboard({ emails, services, connectedAccounts, onFullScan, isScanning, scanProgress, scanTotal }: Props) {
  const categoryCount: Record<string, number> = {};
  const sourceCount: Record<string, number> = {};
  const riskCount: Record<string, number> = { low: 0, medium: 0, high: 0, critical: 0 };

  services.forEach((s) => {
    categoryCount[s.category] = (categoryCount[s.category] || 0) + 1;
    sourceCount[s.source] = (sourceCount[s.source] || 0) + 1;
    riskCount[s.riskLevel] = (riskCount[s.riskLevel] || 0) + 1;
  });

  const totalConnections = services.reduce((acc, s) => acc + s.emailIds.length, 0);
  const sortedCategories = Object.entries(categoryCount).sort((a, b) => b[1] - a[1]);
  const maxCatCount = Math.max(...Object.values(categoryCount), 1);

  const sourceLabels: Record<string, string> = {
    email: '📧 Email Inbox',
    'password-manager': '🔑 Password Manager',
    manual: '✏️ Manual Entry',
    'browser-export': '🌐 Browser Export',
  };

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      {/* Full Scan Section */}
      <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              🔍 Full Scan
            </h3>
            <p className="text-[11px] text-slate-400 mt-1">
              Scans every email in your inbox to discover all service connections. This takes longer but finds everything.
            </p>
          </div>
        </div>

        {isScanning ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Scanning...</span>
              <span>{scanProgress} / {scanTotal}</span>
            </div>
            <div className="h-2 rounded-full bg-slate-700 overflow-hidden">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                style={{ width: `${scanTotal > 0 ? (scanProgress / scanTotal) * 100 : 0}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2 mt-2">
            {connectedAccounts.map((account) => {
              const emailIdentity = emails.find(e => e.email === account);
              if (!emailIdentity) return null;
              return (
                <button
                  key={account}
                  onClick={() => onFullScan(emailIdentity.id, account)}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-700/50 hover:bg-slate-600/50 border border-slate-600/50 transition-colors text-xs text-slate-300"
                >
                  <div className="w-2 h-2 rounded-full" style={{ backgroundColor: emailIdentity.color }} />
                  Full Scan {account}
                </button>
              );
            })}
            {connectedAccounts.length === 0 && (
              <p className="text-xs text-slate-500">Connect a Gmail account first</p>
            )}
          </div>
        )}
      </div>

      {/* Top Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Services" value={services.length} icon="🌐" color="from-blue-500/20 to-blue-600/5" />
        <StatCard label="Identities" value={emails.length} icon="✉️" color="from-purple-500/20 to-purple-600/5" />
        <StatCard label="Connections" value={totalConnections} icon="🔗" color="from-teal-500/20 to-teal-600/5" />
        <StatCard
          label="High Risk"
          value={riskCount.high + riskCount.critical}
          icon="⚠️"
          color="from-red-500/20 to-red-600/5"
          highlight
        />
      </div>

      {/* Risk Overview */}
      <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-5">
        <h3 className="text-sm font-semibold text-slate-200 mb-4">Risk Assessment</h3>
        <div className="grid grid-cols-4 gap-3">
          {(['low', 'medium', 'high', 'critical'] as const).map((level) => (
            <div key={level} className="text-center">
              <div
                className="text-2xl font-bold mb-1"
                style={{ color: RISK_COLORS[level] }}
              >
                {riskCount[level]}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">
                {level}
              </div>
              <div className="mt-2 h-2 rounded-full bg-slate-700 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${services.length ? (riskCount[level] / services.length) * 100 : 0}%`,
                    backgroundColor: RISK_COLORS[level],
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-5">
        <h3 className="text-sm font-semibold text-slate-200 mb-4">Services by Category</h3>
        <div className="space-y-3">
          {sortedCategories.map(([cat, count]) => (
            <div key={cat} className="flex items-center gap-3">
              <span className="text-lg w-7 text-center">{CATEGORY_ICONS[cat] || '🔗'}</span>
              <span className="text-xs text-slate-300 w-24 capitalize">{cat}</span>
              <div className="flex-1 h-6 bg-slate-700/50 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full flex items-center pl-2 text-[10px] font-bold text-white transition-all duration-500"
                  style={{
                    width: `${(count / maxCatCount) * 100}%`,
                    backgroundColor: CATEGORY_COLORS[cat] || '#6b7280',
                    minWidth: '28px',
                  }}
                >
                  {count}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Data Sources */}
      <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-5">
        <h3 className="text-sm font-semibold text-slate-200 mb-4">Data Sources</h3>
        <div className="grid grid-cols-2 gap-3">
          {Object.entries(sourceLabels).map(([key, label]) => (
            <div key={key} className="bg-slate-900/50 rounded-lg p-3 border border-slate-700/30">
              <div className="text-lg font-bold text-slate-200">{sourceCount[key] || 0}</div>
              <div className="text-[11px] text-slate-400">{label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Per-Email Breakdown */}
      <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-5">
        <h3 className="text-sm font-semibold text-slate-200 mb-4">Per-Identity Breakdown</h3>
        <div className="space-y-4">
          {emails.map((email) => {
            const connected = services.filter((s) => s.emailIds.includes(email.id));
            return (
              <div key={email.id} className="border border-slate-700/30 rounded-lg p-3">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: email.color }} />
                  <span className="text-xs text-slate-300 font-medium">{email.email}</span>
                  <span className="ml-auto text-xs text-slate-500">{connected.length} services</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {connected.map((s) => (
                    <span
                      key={s.id}
                      className="text-[10px] px-2 py-0.5 rounded-full border"
                      style={{
                        borderColor: CATEGORY_COLORS[s.category] + '60',
                        color: CATEGORY_COLORS[s.category],
                        backgroundColor: CATEGORY_COLORS[s.category] + '15',
                      }}
                    >
                      {s.name}
                    </span>
                  ))}
                </div>
                {/* Other Identities (non-authenticated emails) */}
                {emails.filter(e => !connectedAccounts.includes(e.email)).length > 0 && (
                  <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-5">
                    <h3 className="text-sm font-semibold text-slate-200 mb-4">Other Identities</h3>
                    <div className="space-y-3">
                      {emails.filter(e => !connectedAccounts.includes(e.email)).map((email) => {
                        const connected = services.filter(s => s.emailIds.includes(email.id));
                        return (
                          <div key={email.id} className="border border-slate-700/30 rounded-lg p-3">
                            <div className="flex items-center gap-2 mb-2">
                              <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: email.color }} />
                              <span className="text-xs text-slate-300 font-medium truncate">{email.email}</span>
                              <span className="ml-auto text-xs text-slate-500 flex-shrink-0">{connected.length} services</span>
                            </div>
                            {connected.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {connected.map((s) => (
                                  <span
                                    key={s.id}
                                    className="text-[10px] px-2 py-0.5 rounded-full border"
                                    style={{
                                      borderColor: CATEGORY_COLORS[s.category] + '60',
                                      color: CATEGORY_COLORS[s.category],
                                      backgroundColor: CATEGORY_COLORS[s.category] + '15',
                                    }}
                                  >
                                    {s.name}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  color,
  highlight,
}: {
  label: string;
  value: number;
  icon: string;
  color: string;
  highlight?: boolean;
}) {
  return (
    <div className={`bg-gradient-to-br ${color} rounded-xl border border-slate-700/50 p-4`}>
      <div className="flex items-center gap-2 mb-2">
        <span className="text-lg">{icon}</span>
        <span className="text-[10px] text-slate-400 uppercase tracking-wider font-medium">{label}</span>
      </div>
      <div className={`text-3xl font-bold ${highlight ? 'text-red-400' : 'text-slate-100'}`}>
        {value}
      </div>
    </div>
  );
}

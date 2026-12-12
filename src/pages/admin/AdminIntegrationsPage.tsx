import { useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { RefreshCw, CheckCircle2, AlertCircle, Plug, ShieldCheck, ExternalLink, Clock } from "lucide-react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid } from "recharts";

const COLORS = ["#102D78", "#2457D6", "#F59E0B", "#EF4444"];

interface JiraTestState {
  connected: boolean;
  jiraUrl?: string;
  projectKey?: string;
  projectName?: string | null;
  projectId?: string | null;
  projectTypeKey?: string | null;
  leadDisplayName?: string | null;
  responseTimeMs?: number | null;
  testedAt?: string;
  error?: string | null;
  errorCode?: string | null;
}

export default function AdminIntegrationsPage() {
  const { adminFetch } = useAdminAuth();
  const [integrations, setIntegrations] = useState<any[]>([]);
  const [jiraState, setJiraState] = useState<JiraTestState | null>(null);
  const [jiraTesting, setJiraTesting] = useState(false);
  const [jiraAuto, setJiraAuto] = useState<any>(null);
  const [jiraSyncing, setJiraSyncing] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [r, autoRes] = await Promise.all([
      adminFetch("/api/admin/integrations"),
      adminFetch("/api/admin/integrations/jira-automation"),
    ]);
    if (r.ok && r.data) {
      setIntegrations(r.data.integrations || []);
      if (r.data.jiraStatus) setJiraState(r.data.jiraStatus);
    }
    if (autoRes.ok && autoRes.data) {
      setJiraAuto(autoRes.data);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleSyncJiraStatus = async () => {
    setJiraSyncing(true);
    try {
      await adminFetch("/api/admin/integrations/jira-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const autoRes = await adminFetch("/api/admin/integrations/jira-automation");
      if (autoRes.ok && autoRes.data) setJiraAuto(autoRes.data);
    } finally {
      setJiraSyncing(false);
    }
  };

  const handleTestJira = async () => {
    setJiraTesting(true);
    try {
      const r = await adminFetch("/api/admin/integrations/jira-test", {
        method: "POST",
        body: JSON.stringify({}),
      });
      if (r.data?.jira) {
        setJiraState(r.data.jira);
      } else if (!r.ok) {
        setJiraState({
          connected: false,
          jiraUrl: "https://isiwebadmin26.atlassian.net",
          projectKey: "GV",
          testedAt: new Date().toISOString(),
          error: r.error || "Failed to execute Jira connection test.",
        });
      }
      await load();
    } finally {
      setJiraTesting(false);
    }
  };

  const connected = integrations.filter((i) => i.status === "Connected").length;
  const healthy = integrations.filter((i) => ["Healthy", "Ready", "Configured"].includes(i.health)).length;
  const attention = Math.max(0, integrations.length - connected);

  const chartData = useMemo(() => {
    const map = new Map<string, number>();
    integrations.forEach((i) => {
      const s = i.status || "Unknown";
      map.set(s, (map.get(s) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [integrations]);

  return (
    <AdminLayout title="Integrations">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
          <div className="text-xs text-slate-600">
            <strong className="text-[#102D78]">Platform Connectors</strong> · Live status &amp; Supabase Edge Function verification
          </div>
          <button onClick={load} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#102D78] hover:bg-[#2457D6] text-white text-xs font-semibold">
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh Status
          </button>
        </div>

        {/* Dedicated Jira Integration Card (GOVENICS -> Supabase Edge Function -> Jira GV) */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#EAF1FF] text-[#102D78] flex items-center justify-center shrink-0 border border-blue-200">
                <Plug size={18} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-[#102D78] dark:text-white">Jira Integration</h2>
                  {jiraState?.connected ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                      <CheckCircle2 size={12} /> Connected
                    </span>
                  ) : jiraState?.error ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold">
                      <AlertCircle size={12} /> Connection Failed
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-bold">
                      <Clock size={12} /> Not Tested
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Authenticated via Supabase Edge Function (<code className="text-[#2457D6]">jira-connection-test</code>) using Edge Function Secrets
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleTestJira}
              disabled={jiraTesting}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2457D6] hover:bg-[#102D78] disabled:opacity-60 text-white text-xs font-bold transition-colors self-start sm:self-auto"
            >
              <RefreshCw size={13} className={jiraTesting ? "animate-spin" : ""} />
              <span>{jiraTesting ? "Testing Jira Connection..." : "Test Jira Connection"}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Jira Instance</div>
              <a
                href={jiraState?.jiraUrl || "https://isiwebadmin26.atlassian.net"}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[#2457D6] hover:underline mt-1 inline-flex items-center gap-1 truncate max-w-full"
              >
                <span className="truncate">{jiraState?.jiraUrl || "https://isiwebadmin26.atlassian.net"}</span>
                <ExternalLink size={11} className="shrink-0" />
              </a>
            </div>
            <div className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Project Name</div>
              <div className="font-bold text-[#102D78] mt-1">
                {jiraState?.connected ? jiraState.projectName || "Govenics" : "—"}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Project Key</div>
              <div className="font-mono font-bold text-[#102D78] mt-1">
                {jiraState?.projectKey || "GV"}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Last Tested</div>
              <div className="font-semibold text-slate-700 mt-1 tabular-nums">
                {jiraState?.testedAt ? new Date(jiraState.testedAt).toLocaleString() : "Never"}
                {jiraState?.responseTimeMs != null ? ` (${jiraState.responseTimeMs}ms)` : ""}
              </div>
            </div>
          </div>

          {jiraState?.error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">{jiraState.errorCode || "CONNECTION_ERROR"}:</span> {jiraState.error}
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><Plug size={13} className="text-[#2457D6]" /> Total Integrations</div>
            <div className="text-2xl font-bold text-[#102D78] mt-1 tabular-nums">{integrations.length}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><CheckCircle2 size={13} className="text-[#2457D6]" /> Connected</div>
            <div className="text-2xl font-bold text-[#102D78] mt-1 tabular-nums">{connected}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><ShieldCheck size={13} className="text-[#2457D6]" /> Healthy / Ready</div>
            <div className="text-2xl font-bold text-[#102D78] mt-1 tabular-nums">{healthy}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><AlertCircle size={13} className="text-amber-600" /> Pending / Disconnected</div>
            <div className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">{attention}</div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
          <h3 className="text-sm font-bold text-[#102D78] mb-3">Connector Status Overview</h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={chartData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={70} label>
                  {chartData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {loading ? (
            <div className="text-xs text-slate-400">Checking integrations...</div>
          ) : (
            integrations.map((i) => (
              <div key={i.name} className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#102D78]">{i.name}</h3>
                  {i.status === "Connected" ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EAF1FF] text-[#102D78] text-[11px] font-semibold">
                      <CheckCircle2 size={12} /> Connected
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold">
                      <AlertCircle size={12} /> {i.status}
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500">Health: <strong>{i.health}</strong></div>
                <div className="text-xs text-slate-600">{i.details}</div>
              </div>
            ))
          )}
        </div>

        {/* Jira Compliance Automation Monitoring Section */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#102D78]">Jira Compliance Automation Monitoring (Project GV)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live compliance schedule tasks, notices, outstanding dues, penalty exposure, and sync health across organizations.
              </p>
            </div>
            <button
              onClick={handleSyncJiraStatus}
              disabled={jiraSyncing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2457D6] text-white text-xs font-semibold hover:bg-[#102D78] disabled:opacity-60 self-start sm:self-auto"
            >
              <RefreshCw size={14} className={jiraSyncing ? "animate-spin" : ""} />
              <span>{jiraSyncing ? "Syncing Jira..." : "Sync Jira Status"}</span>
            </button>
          </div>

          {(() => {
            const m = jiraAuto?.metrics || {};
            const byCategory = Object.entries(m.byCategory || {}).map(([name, value]) => ({ name, value }));
            const tasks = jiraAuto?.tasks || [];
            return (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-[11px] font-semibold text-slate-500">Total Tasks</div>
                    <div className="text-lg font-extrabold text-[#102D78]">{m.totalTasks ?? 0}</div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-[11px] font-semibold text-slate-500">Upcoming</div>
                    <div className="text-lg font-extrabold text-[#2457D6]">{m.upcomingTasks ?? 0}</div>
                  </div>
                  <div className="p-3 rounded-lg border border-rose-200 bg-rose-50">
                    <div className="text-[11px] font-semibold text-rose-700">Overdue</div>
                    <div className="text-lg font-extrabold text-rose-700">{m.overdueTasks ?? 0}</div>
                  </div>
                  <div className="p-3 rounded-lg border border-amber-200 bg-amber-50">
                    <div className="text-[11px] font-semibold text-amber-800">Open Notices &amp; Dues</div>
                    <div className="text-lg font-extrabold text-amber-800">{m.openNoticesAndDues ?? 0}</div>
                  </div>
                  <div className="p-3 rounded-lg border border-rose-200 bg-rose-50">
                    <div className="text-[11px] font-semibold text-rose-700">Penalty Exposure</div>
                    <div className="text-lg font-extrabold text-rose-700">₹{Number(m.totalPenaltyExposure || 0).toLocaleString("en-IN")}</div>
                  </div>
                  <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50">
                    <div className="text-[11px] font-semibold text-emerald-800">Completed / Pending</div>
                    <div className="text-lg font-extrabold text-emerald-800">{m.completedTasks ?? 0} / {m.pendingTasks ?? 0}</div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-[11px] font-semibold text-slate-500">Failed Syncs</div>
                    <div className="text-lg font-extrabold text-slate-800">{m.failedSyncsCount ?? 0}</div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  <span>Last Successful Sync: <strong>{m.lastSuccessfulSync ? new Date(m.lastSuccessfulSync).toLocaleString() : "Not synced yet"}</strong></span>
                  <span>Logs Recorded: <strong>{(jiraAuto?.logs || []).length}</strong></span>
                </div>

                {byCategory.length > 0 && (
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={byCategory} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#334155" }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#334155" }} />
                        <Tooltip />
                        <Bar dataKey="value" fill="#2457D6" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {tasks.length > 0 && (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Jira Key</th>
                          <th className="px-3 py-2 font-semibold">Type</th>
                          <th className="px-3 py-2 font-semibold">Organization</th>
                          <th className="px-3 py-2 font-semibold">Category</th>
                          <th className="px-3 py-2 font-semibold">Compliance / Notice</th>
                          <th className="px-3 py-2 font-semibold">Due Date</th>
                          <th className="px-3 py-2 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {tasks.slice(0, 15).map((t: any) => (
                          <tr key={t.id} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2 font-mono font-bold text-[#2457D6]">{t.jira_issue_key}</td>
                            <td className="px-3 py-2">{t.issue_type}</td>
                            <td className="px-3 py-2">{t.company_name || t.company_id}</td>
                            <td className="px-3 py-2">{t.compliance_category}</td>
                            <td className="px-3 py-2 font-medium text-slate-800">{t.compliance_name}</td>
                            <td className="px-3 py-2">{t.due_date || "—"}</td>
                            <td className="px-3 py-2">
                              <span className="px-2 py-0.5 rounded-full bg-[#EAF1FF] text-[#102D78] font-semibold text-[11px]">
                                {t.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            );
          })()}
        </div>
      </div>
    </AdminLayout>
  );
}

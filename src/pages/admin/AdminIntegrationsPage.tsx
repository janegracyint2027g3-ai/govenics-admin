import { useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { useAdminAuth } from "@/context/AdminAuthContext";
import {
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Plug,
  ShieldCheck,
  ExternalLink,
  Clock,
  Database,
  Server,
  Globe,
  FileSpreadsheet,
  Activity,
  Layers,
} from "lucide-react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";

const PIE_COLORS = ["#0C1B3A", "#102D78", "#2457D6", "#60A5FA", "#93C5FD"];
const BLUE_TOOLTIP_PROPS = {
  contentStyle: {
    backgroundColor: "#0C1B3A",
    borderColor: "#1E3A8A",
    borderRadius: "10px",
    color: "#FFFFFF",
    fontSize: "12px",
  },
  labelStyle: { color: "#FFFFFF", fontWeight: 700 },
  itemStyle: { color: "#BAE6FD", fontWeight: 600 },
};

interface IntegrationSummary {
  key: string;
  name: string;
  category: string;
  status: string;
  health: string;
  latencyMs: number | null;
  endpoint: string;
  details: string;
}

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

interface IntegrationDetails {
  cms?: {
    connected: boolean;
    baseUrl: string;
    adminUrl?: string;
    latencyMs: number | null;
    totalPosts: number;
    totalPages: number;
    publishedCount: number;
    draftCount: number;
    latestModifiedAt: string | null;
    recentItems: Array<{
      id: number;
      title: string;
      type: string;
      status: string;
      link: string;
      modified: string;
    }>;
  };
  redis?: {
    connected: boolean;
    mode: string;
    latencyMs: number | null;
    totalKeys: number | null;
    namespaces: {
      users: number;
      companies: number;
      sessions: number;
      setupProfiles: number;
      periodicity: number;
      checklists: number;
    };
  };
  linkedin?: {
    profileUrl: string;
    handle: string;
    connectedProfile?: {
      fullName: string;
      email: string;
      memberId: string;
      profilePicture: string;
      connectionStatus: string;
      retrievedAt: string;
      dataSource: string;
    } | null;
    analytics?: {
      totalConnections: number | null;
      postsCount: number | null;
      impressions: number | null;
      totalLeads: number;
      sheetLeadsCount?: number;
      supabaseLeadsCount?: number;
      profileViews?: number | null;
      engagementRate?: string | null;
      syncedAt?: string | null;
      dataSource?: string | null;
      history?: Array<{
        syncedAt: string;
        totalConnections: number | null;
        postsCount: number | null;
        impressions: number | null;
        leads: number | null;
      }>;
    };
    totalLeads: number;
    leadsByStatus: Array<{ status: string; count: number }>;
    latestLeadAt: string | null;
    totalVisits: number;
    visitsLast30d: number;
    latestVisitAt: string | null;
    outreachTotal?: number;
    outreachCompanies?: number;
    outreachByStatus?: Array<{ status: string; count: number }>;
    recentOutreach?: Array<{
      recordId: string;
      fullName: string;
      company: string;
      linkedinUrl: string;
      status: string;
      actionType: string;
      timestamp: string;
    }>;
  };
  googleSheets?: {
    configured: boolean;
    online?: boolean;
    spreadsheetId?: string;
    spreadsheetUrl?: string;
    spreadsheetName?: string;
    serviceName?: string;
    latencyMs?: number | null;
    totalTabs?: number;
    populatedTabsCount?: number;
    totalSheetRows?: number;
    tabAudits?: Array<{ name: string; rows: number; populated: boolean }>;
    totalJobs: number;
    completedJobs: number;
    pendingJobs: number;
    failedJobs: number;
    successRate: number | null;
    lastSyncedAt: string | null;
    byTarget: Array<{ target: string; total: number; completed: number; failed: number; pending: number }>;
    recentJobs: Array<{
      id: string;
      target_table: string;
      status: string;
      created_at: string;
      last_error?: string | null;
    }>;
  };
  supabase?: {
    connected: boolean;
    host: string | null;
    latencyMs: number | null;
    totalRows: number;
    tables: Array<{ table: string; count: number }>;
  };
}

function StatusBadge({ status }: { status: string }) {
  if (status === "Connected") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
        <CheckCircle2 size={12} /> Connected
      </span>
    );
  }
  if (status === "Not Tested" || status === "Not Configured") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">
        <Clock size={12} /> {status}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold">
      <AlertCircle size={12} /> {status}
    </span>
  );
}

export default function AdminIntegrationsPage() {
  const { adminFetch } = useAdminAuth();
  const [integrations, setIntegrations] = useState<IntegrationSummary[]>([]);
  const [details, setDetails] = useState<IntegrationDetails>({});
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [jiraState, setJiraState] = useState<JiraTestState | null>(null);
  const [jiraTesting, setJiraTesting] = useState(false);
  const [jiraAuto, setJiraAuto] = useState<any>(null);
  const [jiraSyncing, setJiraSyncing] = useState(false);
  const [sheetsSyncing, setSheetsSyncing] = useState(false);
  const [sheetsSyncMsg, setSheetsSyncMsg] = useState<string | null>(null);
  const [showLiForm, setShowLiForm] = useState(false);
  const [liSaving, setLiSaving] = useState(false);
  const [liSaveMsg, setLiSaveMsg] = useState<string | null>(null);
  const [liForm, setLiForm] = useState({
    totalConnections: "",
    postsCount: "",
    impressions: "",
    totalLeads: "",
    profileViews: "",
    engagementRate: "",
  });
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [r, autoRes] = await Promise.all([
      adminFetch("/api/admin/integrations"),
      adminFetch("/api/admin/integrations/jira-automation"),
    ]);
    if (r.ok && r.data) {
      setIntegrations(r.data.integrations || []);
      setDetails(r.data.details || {});
      setCheckedAt(r.data.checkedAt || null);
      if (r.data.jiraStatus) setJiraState(r.data.jiraStatus);
    }
    if (autoRes.ok && autoRes.data) {
      setJiraAuto(autoRes.data);
    }
    setLoading(false);
  };

  useEffect(() => {
    document.title = "Integrations | GOVENICS Super Admin";
    load();
  }, []);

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

  const handleSyncSheets = async () => {
    setSheetsSyncing(true);
    setSheetsSyncMsg(null);
    try {
      const r = await adminFetch("/api/admin/integrations/sheets-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (r.ok && r.data?.syncResult) {
        const sr = r.data.syncResult;
        setSheetsSyncMsg(
          `Synced ${sr.synced ?? 0} of ${sr.processed ?? 0} queued jobs (Failed: ${sr.failed ?? 0}).`
        );
      } else {
        setSheetsSyncMsg(r.error || "Sync check completed.");
      }
      await load();
    } finally {
      setSheetsSyncing(false);
    }
  };

  const handleSaveLinkedInAnalytics = async (e: React.FormEvent) => {
    e.preventDefault();
    setLiSaving(true);
    setLiSaveMsg(null);
    try {
      const r = await adminFetch("/api/admin/integrations/linkedin-analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountName: details.linkedin?.connectedProfile?.fullName || "Govenics SM Manager",
          memberId: details.linkedin?.connectedProfile?.memberId || "WbrEda2Xom",
          totalConnections: liForm.totalConnections,
          postsCount: liForm.postsCount,
          impressions: liForm.impressions,
          totalLeads: liForm.totalLeads === "" ? (details.linkedin?.analytics?.totalLeads ?? 0) : liForm.totalLeads,
          profileViews: liForm.profileViews,
          engagementRate: liForm.engagementRate,
        }),
      });
      if (r.ok && r.data?.saved) {
        setLiSaveMsg("Saved to Google Sheets (LinkedIn Analytics tab) & refreshed live.");
        setShowLiForm(false);
        await load();
      } else {
        setLiSaveMsg(r.error || "Failed to save LinkedIn Analytics snapshot.");
      }
    } finally {
      setLiSaving(false);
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

  const connectedCount = integrations.filter((i) => i.status === "Connected").length;
  const healthyCount = integrations.filter((i) => i.health === "Healthy").length;

  const latencySeries = useMemo(
    () =>
      integrations
        .filter((i) => typeof i.latencyMs === "number")
        .map((i) => ({
          name: String(i.name || "").replace(" Integration", ""),
          latencyMs: i.latencyMs as number,
        })),
    [integrations]
  );

  const avgLatencyMs = useMemo(() => {
    if (latencySeries.length === 0) return null;
    const sum = latencySeries.reduce((acc, item) => acc + item.latencyMs, 0);
    return Math.round(sum / latencySeries.length);
  }, [latencySeries]);

  const statusPieData = useMemo(() => {
    const map = new Map<string, number>();
    integrations.forEach((i) => {
      const s = i.status || "Unknown";
      map.set(s, (map.get(s) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [integrations]);

  const supabaseChartData = useMemo(
    () =>
      (details.supabase?.tables || []).map((t) => ({
        name: String(t?.table || "").replace(/_/g, " "),
        rows: Number(t?.count ?? 0),
      })),
    [details.supabase]
  );

  const redisChartData = useMemo(() => {
    const ns = details.redis?.namespaces;
    if (!ns) return [];
    return [
      { name: "Users", keys: ns.users },
      { name: "Companies", keys: ns.companies },
      { name: "Sessions", keys: ns.sessions },
      { name: "Setup", keys: ns.setupProfiles },
      { name: "Periodicity", keys: ns.periodicity },
      { name: "Checklists", keys: ns.checklists },
    ];
  }, [details.redis]);

  const cms = details.cms;
  const redisInfo = details.redis;
  const linkedin = details.linkedin;
  const sheets = details.googleSheets;
  const sb = details.supabase;

  return (
    <AdminLayout title="Integrations">
      <div className="space-y-6">
        {/* Live Telemetry Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
          <div className="text-xs text-slate-600">
            <strong className="text-[#102D78]">6 Core Platform Integrations</strong> · Jira, WordPress CMS, Upstash Redis, LinkedIn, Google Sheets &amp; Supabase
            {checkedAt && (
              <span className="ml-2 text-slate-400">
                (Live probe: {new Date(checkedAt).toLocaleTimeString()})
              </span>
            )}
          </div>
          <button
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#102D78] hover:bg-[#2457D6] disabled:opacity-60 text-white text-xs font-semibold transition-colors"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh Live Telemetry
          </button>
        </div>

        {/* Top 4 Live Executive Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <Plug size={13} className="text-[#2457D6]" /> Core Integrations
            </div>
            <div className="text-2xl font-extrabold text-[#102D78] mt-1 tabular-nums">
              {integrations.length || 6}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Jira · CMS · Redis · LinkedIn · Sheets · Supabase</div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <CheckCircle2 size={13} className="text-emerald-600" /> Connected
            </div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
              {connectedCount} <span className="text-sm font-semibold text-slate-400">/ {integrations.length || 6}</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Live verified endpoints</div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <ShieldCheck size={13} className="text-[#2457D6]" /> Healthy / Operational
            </div>
            <div className="text-2xl font-extrabold text-[#102D78] mt-1 tabular-nums">
              {healthyCount}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {Math.max(0, (integrations.length || 6) - healthyCount)} requiring attention or test
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <Activity size={13} className="text-[#2457D6]" /> Avg Live Latency
            </div>
            <div className="text-2xl font-extrabold text-[#102D78] mt-1 tabular-nums">
              {avgLatencyMs !== null ? `${avgLatencyMs} ms` : "—"}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Across {latencySeries.length} real-time pinged services
            </div>
          </div>
        </div>

        {/* Live Graphs Row 1: Status Distribution + Live Response Latency */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-bold text-[#102D78] mb-1">Connector Status Overview</h3>
            <p className="text-[11px] text-slate-400 mb-3">Real-time health distribution across the 6 platform integrations</p>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusPieData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={42} outerRadius={74} label>
                    {statusPieData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip {...BLUE_TOOLTIP_PROPS} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-bold text-[#102D78] mb-1">Measured Response Latency (ms)</h3>
            <p className="text-[11px] text-slate-400 mb-3">Actual round-trip latency recorded on the latest live health probe</p>
            {latencySeries.length > 0 ? (
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={latencySeries} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#334155" }} />
                    <YAxis unit="ms" tick={{ fontSize: 11, fill: "#334155" }} />
                    <Tooltip {...BLUE_TOOLTIP_PROPS} formatter={(val: any) => [`${val} ms`, "Latency"]} />
                    <Bar dataKey="latencyMs" fill="#2457D6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-52 flex items-center justify-center text-xs text-slate-400">
                No latency measurements recorded yet.
              </div>
            )}
          </div>
        </div>

        {/* Live Graphs Row 2: Supabase Live Table Counts + Redis Key Distribution */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-bold text-[#102D78] mb-1">Supabase Live Table Volume</h3>
            <p className="text-[11px] text-slate-400 mb-3">
              Exact live row counts queried directly from PostgreSQL ({(sb?.totalRows ?? 0).toLocaleString("en-IN")} total records)
            </p>
            {supabaseChartData.length > 0 ? (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={supabaseChartData} margin={{ top: 8, right: 12, left: 0, bottom: 28 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" angle={-20} textAnchor="end" interval={0} tick={{ fontSize: 10, fill: "#334155" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#334155" }} />
                    <Tooltip {...BLUE_TOOLTIP_PROPS} />
                    <Bar dataKey="rows" fill="#102D78" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                Supabase table metrics unavailable.
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-bold text-[#102D78] mb-1">Redis Live Key Distribution</h3>
            <p className="text-[11px] text-slate-400 mb-3">
              Live key counts across active GOVENICS namespaces ({redisInfo?.totalKeys ?? 0} total keys)
            </p>
            {redisChartData.length > 0 ? (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={redisChartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#334155" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#334155" }} />
                    <Tooltip {...BLUE_TOOLTIP_PROPS} />
                    <Bar dataKey="keys" fill="#0EA5E9" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                Redis key metrics unavailable.
              </div>
            )}
          </div>
        </div>

        {/* ── 1. JIRA INTEGRATION ─────────────────────────────────────────────── */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#EAF1FF] text-[#102D78] flex items-center justify-center shrink-0 border border-blue-200">
                <Plug size={18} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-[#102D78] dark:text-white">1. Jira Integration</h2>
                  <StatusBadge
                    status={jiraState?.connected ? "Connected" : jiraState?.error ? "Connection Failed" : "Not Tested"}
                  />
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Authenticated via Supabase Edge Function (<code className="text-[#2457D6]">jira-connection-test</code> &amp;{" "}
                  <code className="text-[#2457D6]">jira-compliance-engine</code>)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTestJira}
                disabled={jiraTesting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2457D6] hover:bg-[#102D78] disabled:opacity-60 text-white text-xs font-bold transition-colors"
              >
                <RefreshCw size={13} className={jiraTesting ? "animate-spin" : ""} />
                <span>{jiraTesting ? "Testing..." : "Test Jira Connection"}</span>
              </button>
              <button
                type="button"
                onClick={handleSyncJiraStatus}
                disabled={jiraSyncing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:border-[#2457D6] text-[#102D78] text-xs font-bold disabled:opacity-60"
              >
                <RefreshCw size={13} className={jiraSyncing ? "animate-spin" : ""} />
                <span>{jiraSyncing ? "Syncing..." : "Sync Jira Status"}</span>
              </button>
            </div>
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
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Project Name &amp; Key</div>
              <div className="font-bold text-[#102D78] mt-1">
                {jiraState?.connected ? `${jiraState.projectName || "Govenics"} (${jiraState.projectKey || "GV"})` : `Key: ${jiraState?.projectKey || "GV"}`}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Project Lead</div>
              <div className="font-semibold text-slate-700 mt-1">{jiraState?.leadDisplayName || "—"}</div>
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

          {/* Live Jira Compliance Automation Monitoring */}
          {(() => {
            const m = jiraAuto?.metrics || {};
            const byCategory = Object.entries(m.byCategory || {}).map(([name, value]) => ({ name, value }));
            const tasks = jiraAuto?.tasks || [];
            return (
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-[11px] font-semibold text-slate-500">Total Tasks</div>
                    <div className="text-lg font-extrabold text-[#102D78] tabular-nums">{m.totalTasks ?? 0}</div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-[11px] font-semibold text-slate-500">Upcoming</div>
                    <div className="text-lg font-extrabold text-[#2457D6] tabular-nums">{m.upcomingTasks ?? 0}</div>
                  </div>
                  <div className="p-3 rounded-lg border border-rose-200 bg-rose-50">
                    <div className="text-[11px] font-semibold text-rose-700">Overdue</div>
                    <div className="text-lg font-extrabold text-rose-700 tabular-nums">{m.overdueTasks ?? 0}</div>
                  </div>
                  <div className="p-3 rounded-lg border border-amber-200 bg-amber-50">
                    <div className="text-[11px] font-semibold text-amber-800">Open Notices</div>
                    <div className="text-lg font-extrabold text-amber-800 tabular-nums">{m.openNoticesAndDues ?? 0}</div>
                  </div>
                  <div className="p-3 rounded-lg border border-rose-200 bg-rose-50">
                    <div className="text-[11px] font-semibold text-rose-700">Penalty Exposure</div>
                    <div className="text-lg font-extrabold text-rose-700 tabular-nums">
                      ₹{Number(m.totalPenaltyExposure || 0).toLocaleString("en-IN")}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50">
                    <div className="text-[11px] font-semibold text-emerald-800">Done / Pending</div>
                    <div className="text-lg font-extrabold text-emerald-800 tabular-nums">
                      {m.completedTasks ?? 0} / {m.pendingTasks ?? 0}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-[11px] font-semibold text-slate-500">Failed Syncs</div>
                    <div className="text-lg font-extrabold text-slate-800 tabular-nums">{m.failedSyncsCount ?? 0}</div>
                  </div>
                </div>

                {byCategory.length > 0 && (
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={byCategory} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#334155" }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#334155" }} />
                        <Tooltip {...BLUE_TOOLTIP_PROPS} />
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
                        {tasks.slice(0, 10).map((t: any) => (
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
              </div>
            );
          })()}
        </div>

        {/* ── 2–6. DETAILED CARDS FOR CMS, REDIS, LINKEDIN, GOOGLE SHEETS, SUPABASE ── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* 2. CMS Integration (WordPress) */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#EAF1FF] text-[#102D78] flex items-center justify-center shrink-0 border border-blue-200">
                  <Globe size={17} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#102D78]">2. CMS Integration (WordPress)</h3>
                  <div className="flex flex-wrap items-center gap-3 mt-0.5">
                    <a
                      href={cms?.adminUrl || "https://cms.govenics.com/wp-admin/index.php"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-bold text-[#102D78] hover:text-[#2457D6] hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open WP Admin</span>
                      <ExternalLink size={10} />
                    </a>
                    <span className="text-slate-300">·</span>
                    <a
                      href={cms?.baseUrl || "https://cms.govenics.com/wp-json/wp/v2"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] text-[#2457D6] hover:underline inline-flex items-center gap-1"
                    >
                      <span>REST API</span>
                      <ExternalLink size={10} />
                    </a>
                  </div>
                </div>
              </div>
              <StatusBadge status={cms?.connected ? "Connected" : "Disconnected"} />
            </div>

            <div className="grid grid-cols-4 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                <div className="text-[10px] font-bold uppercase text-slate-400">Posts</div>
                <div className="text-lg font-extrabold text-[#102D78] tabular-nums">{cms?.totalPosts ?? 0}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                <div className="text-[10px] font-bold uppercase text-slate-400">Pages</div>
                <div className="text-lg font-extrabold text-[#102D78] tabular-nums">{cms?.totalPages ?? 0}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                <div className="text-[10px] font-bold uppercase text-slate-400">Published</div>
                <div className="text-lg font-extrabold text-emerald-700 tabular-nums">{cms?.publishedCount ?? 0}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                <div className="text-[10px] font-bold uppercase text-slate-400">Latency</div>
                <div className="text-lg font-extrabold text-[#2457D6] tabular-nums">
                  {cms?.latencyMs != null ? `${cms.latencyMs}ms` : "—"}
                </div>
              </div>
            </div>

            {cms?.recentItems && cms.recentItems.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Latest Live Content</div>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                  {cms.recentItems.slice(0, 4).map((item) => (
                    <div key={`${item.type}-${item.id}`} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <a
                        href={item.link || "#"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-slate-700 hover:text-[#2457D6] truncate"
                      >
                        {item.title}
                      </a>
                      <span className="shrink-0 text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                        {item.type}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 3. Redis Integration */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#EAF1FF] text-[#102D78] flex items-center justify-center shrink-0 border border-blue-200">
                  <Server size={17} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#102D78]">3. Redis (Upstash)</h3>
                  <div className="text-[11px] text-slate-500">
                    Mode: <strong className="text-[#102D78]">{redisInfo?.mode || "Checking..."}</strong>
                  </div>
                </div>
              </div>
              <StatusBadge status={redisInfo?.connected ? "Connected" : "Disconnected"} />
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                <div className="text-[10px] font-bold uppercase text-slate-400">Total Keys</div>
                <div className="text-lg font-extrabold text-[#102D78] tabular-nums">{redisInfo?.totalKeys ?? 0}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                <div className="text-[10px] font-bold uppercase text-slate-400">Active Sessions</div>
                <div className="text-lg font-extrabold text-[#2457D6] tabular-nums">
                  {redisInfo?.namespaces?.sessions ?? 0}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                <div className="text-[10px] font-bold uppercase text-slate-400">Ping Latency</div>
                <div className="text-lg font-extrabold text-emerald-700 tabular-nums">
                  {redisInfo?.latencyMs != null ? `${redisInfo.latencyMs}ms` : "—"}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-[11px] bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div>Users: <strong className="text-[#102D78]">{redisInfo?.namespaces?.users ?? 0}</strong></div>
              <div>Companies: <strong className="text-[#102D78]">{redisInfo?.namespaces?.companies ?? 0}</strong></div>
              <div>Setup Profiles: <strong className="text-[#102D78]">{redisInfo?.namespaces?.setupProfiles ?? 0}</strong></div>
              <div>Periodicity: <strong className="text-[#102D78]">{redisInfo?.namespaces?.periodicity ?? 0}</strong></div>
              <div>Checklists: <strong className="text-[#102D78]">{redisInfo?.namespaces?.checklists ?? 0}</strong></div>
              <div>TTL Policy: <strong className="text-[#102D78]">30m JWT</strong></div>
            </div>
          </div>

          {/* 4. LinkedIn Integration */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#EAF1FF] text-[#0A66C2] flex items-center justify-center shrink-0 border border-blue-200">
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                    <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#102D78]">4. LinkedIn Integration &amp; Analytics</h3>
                  <a
                    href={linkedin?.profileUrl || "https://www.linkedin.com/in/govenics-sm-manager/"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-[#0A66C2] font-semibold hover:underline inline-flex items-center gap-1"
                  >
                    <span>{linkedin?.connectedProfile?.fullName || "Govenics SM Manager"}</span>
                    <ExternalLink size={10} />
                  </a>
                  {linkedin?.connectedProfile?.email && (
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      OAuth Connected · {linkedin.connectedProfile.email} · ID: <span className="font-mono">{linkedin.connectedProfile.memberId || "—"}</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLiForm({
                      totalConnections: linkedin?.analytics?.totalConnections != null ? String(linkedin.analytics.totalConnections) : "",
                      postsCount: linkedin?.analytics?.postsCount != null ? String(linkedin.analytics.postsCount) : "",
                      impressions: linkedin?.analytics?.impressions != null ? String(linkedin.analytics.impressions) : "",
                      totalLeads: String(linkedin?.analytics?.totalLeads ?? linkedin?.totalLeads ?? 0),
                      profileViews: linkedin?.analytics?.profileViews != null ? String(linkedin.analytics.profileViews) : "",
                      engagementRate: linkedin?.analytics?.engagementRate || "",
                    });
                    setLiSaveMsg(null);
                    setShowLiForm((v) => !v);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#EAF1FF] hover:bg-blue-100 text-[#0C2D9C] border border-blue-200 text-[11px] font-bold transition"
                >
                  {showLiForm ? "Close" : "Update Analytics"}
                </button>
                <StatusBadge status="Connected" />
              </div>
            </div>

            {/* Primary LinkedIn Analytics KPIs (Connections, Posts, Impressions, Leads, Visits, Outreach) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                <div className="text-[10px] font-bold uppercase text-slate-400">Total Connections</div>
                <div className="text-lg font-extrabold text-[#102D78] tabular-nums">
                  {linkedin?.analytics?.totalConnections != null ? linkedin.analytics.totalConnections.toLocaleString("en-IN") : "—"}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                <div className="text-[10px] font-bold uppercase text-slate-400">Posts Count</div>
                <div className="text-lg font-extrabold text-[#0A66C2] tabular-nums">
                  {linkedin?.analytics?.postsCount != null ? linkedin.analytics.postsCount.toLocaleString("en-IN") : "—"}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                <div className="text-[10px] font-bold uppercase text-slate-400">Total Impressions</div>
                <div className="text-lg font-extrabold text-[#2457D6] tabular-nums">
                  {linkedin?.analytics?.impressions != null ? linkedin.analytics.impressions.toLocaleString("en-IN") : "—"}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                <div className="text-[10px] font-bold uppercase text-slate-400">LinkedIn Leads</div>
                <div className="text-lg font-extrabold text-[#102D78] tabular-nums">
                  {(linkedin?.analytics?.totalLeads ?? linkedin?.totalLeads ?? 0).toLocaleString("en-IN")}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                <div className="text-[10px] font-bold uppercase text-slate-400">Visits (30d)</div>
                <div className="text-lg font-extrabold text-emerald-700 tabular-nums">
                  {(linkedin?.visitsLast30d ?? 0).toLocaleString("en-IN")}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                <div className="text-[10px] font-bold uppercase text-slate-400">Outreach Log</div>
                <div className="text-lg font-extrabold text-[#102D78] tabular-nums">
                  {(linkedin?.outreachTotal ?? 0).toLocaleString("en-IN")}
                </div>
              </div>
            </div>

            {liSaveMsg && (
              <div className="text-[11px] font-semibold px-3 py-2 rounded-lg bg-blue-50 text-[#0C2D9C] border border-blue-200">
                {liSaveMsg}
              </div>
            )}

            {showLiForm && (
              <form onSubmit={handleSaveLinkedInAnalytics} className="p-3.5 rounded-xl bg-[#F5F7FB] border border-blue-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#102D78]">
                    Sync Verified LinkedIn Analytics → Google Sheet
                  </div>
                  <span className="text-[10px] text-slate-500">Writes to <b>LinkedIn Analytics</b> tab</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-snug">
                  LinkedIn&apos;s OpenID Connect scopes sync profile identity &amp; webhook leads automatically; personal connections, posts, and impressions are restricted by LinkedIn&apos;s API and can be recorded here directly into <b>GOVENICS_TRAFFIC_PROFILE</b>.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase text-slate-500">Total Connections</span>
                    <input
                      type="number"
                      min={0}
                      value={liForm.totalConnections}
                      onChange={(e) => setLiForm((f) => ({ ...f, totalConnections: e.target.value }))}
                      placeholder="e.g. 540"
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#0C1B3A]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase text-slate-500">Posts Count</span>
                    <input
                      type="number"
                      min={0}
                      value={liForm.postsCount}
                      onChange={(e) => setLiForm((f) => ({ ...f, postsCount: e.target.value }))}
                      placeholder="e.g. 24"
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#0C1B3A]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase text-slate-500">Total Impressions</span>
                    <input
                      type="number"
                      min={0}
                      value={liForm.impressions}
                      onChange={(e) => setLiForm((f) => ({ ...f, impressions: e.target.value }))}
                      placeholder="e.g. 12500"
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#0C1B3A]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase text-slate-500">Total Leads</span>
                    <input
                      type="number"
                      min={0}
                      value={liForm.totalLeads}
                      onChange={(e) => setLiForm((f) => ({ ...f, totalLeads: e.target.value }))}
                      placeholder="e.g. 18"
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#0C1B3A]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase text-slate-500">Profile Views</span>
                    <input
                      type="number"
                      min={0}
                      value={liForm.profileViews}
                      onChange={(e) => setLiForm((f) => ({ ...f, profileViews: e.target.value }))}
                      placeholder="Optional"
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#0C1B3A]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase text-slate-500">Engagement Rate</span>
                    <input
                      type="text"
                      value={liForm.engagementRate}
                      onChange={(e) => setLiForm((f) => ({ ...f, engagementRate: e.target.value }))}
                      placeholder="e.g. 4.2%"
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#0C1B3A]"
                    />
                  </label>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowLiForm(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={liSaving}
                    className="px-3.5 py-1.5 rounded-lg bg-[#0C2D9C] hover:bg-[#102D78] text-white text-xs font-bold disabled:opacity-50"
                  >
                    {liSaving ? "Saving to Sheet..." : "Save to Google Sheet"}
                  </button>
                </div>
              </form>
            )}

            {linkedin?.analytics?.history && linkedin.analytics.history.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <span>LinkedIn Analytics Snapshots (Google Sheet)</span>
                  {linkedin.analytics.syncedAt && (
                    <span className="font-normal normal-case text-slate-500">
                      Last synced: {linkedin.analytics.syncedAt.slice(0, 16).replace("T", " ")}
                    </span>
                  )}
                </div>
                <div className="h-36 w-full bg-[#F8FAFC] border border-slate-200 rounded-lg p-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={linkedin.analytics.history.map((h, i) => ({
                        label: h.syncedAt ? h.syncedAt.slice(5, 10) : `#${i + 1}`,
                        Connections: h.totalConnections ?? 0,
                        Posts: h.postsCount ?? 0,
                        Impressions: h.impressions ?? 0,
                        Leads: h.leads ?? 0,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#475569" }} />
                      <YAxis tick={{ fontSize: 10, fill: "#475569" }} />
                      <Tooltip {...BLUE_TOOLTIP_PROPS} />
                      <Bar dataKey="Connections" fill="#0C1B3A" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Impressions" fill="#2457D6" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Posts" fill="#60A5FA" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Leads" fill="#102D78" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {linkedin?.outreachByStatus && linkedin.outreachByStatus.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {linkedin.outreachByStatus.map((s) => (
                  <span key={s.status} className="px-2 py-0.5 rounded-full bg-[#EAF1FF] text-[#102D78] font-bold border border-blue-200">
                    {s.status}: {s.count}
                  </span>
                ))}
              </div>
            )}

            {linkedin?.recentOutreach && linkedin.recentOutreach.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Recent LinkedIn Outreach Log</div>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden max-h-40 overflow-y-auto">
                  {linkedin.recentOutreach.slice(0, 5).map((r) => (
                    <div key={`${r.recordId}-${r.fullName}`} className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <a
                          href={r.linkedinUrl || linkedin.profileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-slate-800 hover:text-[#0A66C2] truncate block"
                        >
                          {r.fullName || r.recordId}
                        </a>
                        <div className="text-[10px] text-slate-500 truncate">{r.company}</div>
                      </div>
                      <span className="shrink-0 px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                        {r.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 5. Google Sheet Integration */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
                  <FileSpreadsheet size={17} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#102D78]">5. Google Sheet Integration</h3>
                  <a
                    href={sheets?.spreadsheetUrl || "https://docs.google.com/spreadsheets/d/1TxCoTbCSnPo6dCZyHoIb399x4P--ov677WgYDFUeErs/edit?usp=sharing"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1"
                  >
                    <span>Open {sheets?.spreadsheetName || "GOVENICS_TRAFFIC_PROFILE"}</span>
                    <ExternalLink size={10} />
                  </a>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={sheets?.online ? "Connected" : sheets?.configured ? "Degraded" : "Not Configured"} />
                <button
                  type="button"
                  onClick={handleSyncSheets}
                  disabled={sheetsSyncing}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#102D78] hover:bg-[#2457D6] disabled:opacity-60 text-white text-[11px] font-bold"
                >
                  <RefreshCw size={11} className={sheetsSyncing ? "animate-spin" : ""} />
                  <span>{sheetsSyncing ? "Syncing..." : "Sync Now"}</span>
                </button>
              </div>
            </div>

            {sheetsSyncMsg && (
              <div className="px-3 py-2 rounded-lg bg-[#EAF1FF] border border-blue-200 text-[#102D78] text-[11px] font-semibold">
                {sheetsSyncMsg}
              </div>
            )}

            <div className="grid grid-cols-4 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                <div className="text-[10px] font-bold uppercase text-slate-400">Live Rows</div>
                <div className="text-lg font-extrabold text-[#102D78] tabular-nums">
                  {(sheets?.totalSheetRows ?? 0).toLocaleString("en-IN")}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                <div className="text-[10px] font-bold uppercase text-emerald-700">Active Tabs</div>
                <div className="text-lg font-extrabold text-emerald-700 tabular-nums">
                  {sheets?.populatedTabsCount ?? 0}/{sheets?.tabAudits?.length ?? 0}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200">
                <div className="text-[10px] font-bold uppercase text-amber-800">Pending Jobs</div>
                <div className="text-lg font-extrabold text-amber-800 tabular-nums">{sheets?.pendingJobs ?? 0}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200">
                <div className="text-[10px] font-bold uppercase text-rose-700">Failed Jobs</div>
                <div className="text-lg font-extrabold text-rose-700 tabular-nums">{sheets?.failedJobs ?? 0}</div>
              </div>
            </div>

            {sheets?.tabAudits && sheets.tabAudits.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Live Worksheet Audit ({sheets.totalTabs ?? sheets.tabAudits.length} total tabs · Webhook {sheets.latencyMs != null ? `${sheets.latencyMs}ms` : ""})
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto pr-1 text-[11px]">
                  {sheets.tabAudits.map((t) => (
                    <div
                      key={t.name}
                      className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-1 ${
                        t.populated
                          ? "bg-emerald-50/60 border-emerald-200 text-slate-800"
                          : "bg-amber-50/70 border-amber-200 text-amber-900"
                      }`}
                    >
                      <span className="truncate font-medium" title={t.name}>{t.name}</span>
                      <span className="font-extrabold tabular-nums shrink-0">{t.rows}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── 6. SUPABASE INTEGRATION (Full-Width Summary & Table Breakdown) ── */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#EAF1FF] text-[#102D78] flex items-center justify-center shrink-0 border border-blue-200">
                <Database size={17} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#102D78]">6. Supabase Integration</h3>
                <div className="text-[11px] text-slate-500">
                  Host: <code className="text-[#2457D6]">{sb?.host || "Not Configured"}</code> · Query Latency:{" "}
                  <strong>{sb?.latencyMs != null ? `${sb.latencyMs}ms` : "—"}</strong>
                </div>
              </div>
            </div>
            <StatusBadge status={sb?.connected ? "Connected" : "Disconnected"} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
            {(sb?.tables || []).map((t) => (
              <div key={t.table} className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase text-slate-400 truncate flex items-center gap-1">
                    <Layers size={10} className="text-[#2457D6] shrink-0" />
                    <span className="truncate">{String(t?.table || "").replace(/_/g, " ")}</span>
                  </div>
                  <div className="text-base font-extrabold text-[#102D78] mt-0.5 tabular-nums">
                    {Number(t?.count ?? 0).toLocaleString("en-IN")}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

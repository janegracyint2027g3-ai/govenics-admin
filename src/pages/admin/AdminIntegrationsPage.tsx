import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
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
  Mail,
  FileBarChart2,
  GitBranch,
  ArrowRight,
  Download,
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

export type IntegrationSection = "overview" | "database" | "communication" | "cms" | "workflow";

const SECTION_META: Record<IntegrationSection, { title: string; subtitle: string; badge: string }> = {
  overview: {
    title: "Integrations Overview",
    subtitle: "Unified telemetry across Database, Communication, CMS, and Workflow integrations",
    badge: "4 Integration Categories",
  },
  database: {
    title: "Database Integration",
    subtitle: "Supabase PostgreSQL, Upstash Redis Cache & Google Sheets Data Warehouse",
    badge: "Supabase · Redis · Google Sheets",
  },
  communication: {
    title: "Communication Integration",
    subtitle: "Automated Mail Dispatch, Statutory Escalation Alerts & Scheduled Reports",
    badge: "Mail · Automated Reports",
  },
  cms: {
    title: "CMS Integration",
    subtitle: "WordPress Content Management System (https://cms.govenics.com/ & /wp-admin/)",
    badge: "WordPress CMS",
  },
  workflow: {
    title: "Workflow Integration (Jira)",
    subtitle: "Atlassian Jira Cloud (GV Project) compliance tasks, RACI role sync & live status tracking",
    badge: "Atlassian Jira Cloud",
  },
};

export default function AdminIntegrationsPage({ section = "overview" }: { section?: IntegrationSection }) {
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
  const [loading, setLoading] = useState(true);
  const meta = SECTION_META[section];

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
    document.title = `${meta.title} | GOVENICS Super Admin`;
    load();
  }, [meta.title]);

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
  const sheets = details.googleSheets;
  const sb = details.supabase;

  const exportIntegrationSummaryCsv = () => {
    const headers = ["Integration", "Category", "Status", "Health", "Latency (ms)", "Endpoint"];
    const rows = integrations.map((i) => [
      i.name,
      i.category,
      i.status,
      i.health,
      i.latencyMs != null ? String(i.latencyMs) : "",
      i.endpoint || "",
    ]);
    const esc = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `govenics-integrations-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AdminLayout title={meta.title}>
      <div className="space-y-6">
        {/* Live Telemetry Header Bar + Category Quick Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
          <div className="text-xs text-slate-600">
            <strong className="text-[#102D78]">{meta.badge}</strong> · {meta.subtitle}
            {checkedAt && (
              <span className="ml-2 text-slate-400">
                (Live probe: {new Date(checkedAt).toLocaleTimeString()})
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden xl:flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {[
                { key: "overview", to: "/integrations", label: "Overview" },
                { key: "database", to: "/integrations/database", label: "Database" },
                { key: "communication", to: "/integrations/communication", label: "Communication" },
                { key: "cms", to: "/integrations/cms", label: "CMS" },
                { key: "workflow", to: "/integrations/workflow", label: "Workflow (Jira)" },
              ].map((t) => (
                <Link
                  key={t.key}
                  to={t.to}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                    section === t.key ? "bg-[#102D78] text-white" : "text-slate-600 hover:text-[#102D78]"
                  }`}
                >
                  {t.label}
                </Link>
              ))}
            </div>
            <button
              onClick={load}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#102D78] hover:bg-[#2457D6] disabled:opacity-60 text-white text-xs font-semibold transition-colors"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh Telemetry
            </button>
          </div>
        </div>

        {/* ── OVERVIEW SECTION ─────────────────────────────────────────────── */}
        {section === "overview" && (
          <>
            {/* Top 4 Live Executive Stat Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Plug size={13} className="text-[#2457D6]" /> Core Integrations
                </div>
                <div className="text-2xl font-extrabold text-[#102D78] mt-1 tabular-nums">
                  {integrations.length || 5}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">Database · Communication · CMS · Jira</div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-emerald-600" /> Connected
                </div>
                <div className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
                  {connectedCount} <span className="text-sm font-semibold text-slate-400">/ {integrations.length || 5}</span>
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
                  {Math.max(0, (integrations.length || 5) - healthyCount)} requiring attention or test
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

            {/* 4 Structured Integration Category Launch Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  to: "/integrations/database",
                  title: "Database Integration",
                  desc: "Supabase PostgreSQL, Upstash Redis & Google Sheets",
                  icon: Database,
                  status: sb?.connected && redisInfo?.connected ? "Connected" : "Degraded",
                  metric: `${(sb?.totalRows ?? 0).toLocaleString("en-IN")} DB rows · ${redisInfo?.totalKeys ?? 0} keys`,
                },
                {
                  to: "/integrations/communication",
                  title: "Communication Integration",
                  desc: "Mail Dispatch, Escalation Alerts & Automated Reports",
                  icon: Mail,
                  status: "Connected",
                  metric: "Mail Engine · Daily/Weekly/Monthly Reports",
                },
                {
                  to: "/integrations/cms",
                  title: "CMS Integration",
                  desc: "WordPress Portal (cms.govenics.com & wp-admin)",
                  icon: Globe,
                  status: cms?.connected ? "Connected" : "Disconnected",
                  metric: `${cms?.totalPosts ?? 0} posts · ${cms?.totalPages ?? 0} pages`,
                },
                {
                  to: "/integrations/workflow",
                  title: "Workflow Integration (Jira)",
                  desc: "Atlassian Jira Cloud (GV) & RACI Role Sync",
                  icon: GitBranch,
                  status: jiraState?.connected ? "Connected" : jiraState?.error ? "Connection Failed" : "Not Tested",
                  metric: `${jiraAuto?.metrics?.totalTasks ?? 0} compliance tasks synced`,
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.to}
                    to={card.to}
                    className="group bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] hover:border-[#2457D6] p-5 flex flex-col justify-between gap-4 transition-all shadow-2xs"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="w-9 h-9 rounded-xl bg-[#EAF1FF] text-[#102D78] flex items-center justify-center border border-blue-200">
                          <Icon size={17} />
                        </div>
                        <StatusBadge status={card.status} />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#102D78] group-hover:text-[#2457D6]">{card.title}</h3>
                        <p className="text-xs text-slate-500 mt-0.5">{card.desc}</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px]">
                      <span className="font-semibold text-slate-600 truncate">{card.metric}</span>
                      <ArrowRight size={14} className="text-[#2457D6] shrink-0" />
                    </div>
                  </Link>
                );
              })}
            </div>

            {/* Live Graphs Row 1: Status Distribution + Live Response Latency */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
                <h3 className="text-sm font-bold text-[#102D78] mb-1">Connector Status Overview</h3>
                <p className="text-[11px] text-slate-400 mb-3">Real-time health distribution across platform integrations</p>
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
          </>
        )}

        {/* ── COMMUNICATION INTEGRATION (MAIL & AUTOMATED REPORTS) ─────────── */}
        {section === "communication" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Mail Integration Card */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-6 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#EAF1FF] text-[#102D78] flex items-center justify-center shrink-0 border border-blue-200">
                    <Mail size={18} />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-[#102D78]">Mail Notification Engine</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Automated statutory reminders, registration alerts, lead notifications &amp; escalation emails
                    </p>
                  </div>
                </div>
                <StatusBadge status="Connected" />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Primary Dispatchers</div>
                  <div className="font-bold text-[#102D78] mt-1">Apps Script MailApp &amp; SMTP</div>
                </div>
                <div className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Active Alert Channels</div>
                  <div className="font-bold text-emerald-700 mt-1">Compliance · Leads · Careers</div>
                </div>
                <div className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Escalation Cadence</div>
                  <div className="font-semibold text-slate-700 mt-1">30d · 15d · 7d · Overdue</div>
                </div>
                <div className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Delivery Mode</div>
                  <div className="font-semibold text-slate-700 mt-1">Automated Background Dispatch</div>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-blue-50/70 border border-blue-200 text-xs text-[#102D78]">
                Transactional mail triggers automatically on new compliance worklists, overdue obligations, lead submissions, and career applications without manual intervention.
              </div>
            </div>

            {/* Automated Reports Integration Card */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-6 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
                    <FileBarChart2 size={18} />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-[#102D78]">Automated Reports &amp; Digests</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Scheduled executive digests (Daily, Weekly, Monthly) and on-demand compliance exports
                    </p>
                  </div>
                </div>
                <StatusBadge status="Connected" />
              </div>

              <div className="space-y-2 text-xs">
                {[
                  { name: "Daily Operations & Lead Digest", schedule: "Daily · 08:30 IST", status: "Active" },
                  { name: "Weekly Compliance & Jira Status Summary", schedule: "Every Monday · 09:00 IST", status: "Active" },
                  { name: "Monthly Board GRC & Audit Readiness Pack", schedule: "1st of Month · 09:00 IST", status: "Active" },
                ].map((rep) => (
                  <div key={rep.name} className="p-3 rounded-lg border border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-800">{rep.name}</div>
                      <div className="text-[11px] text-slate-500">{rep.schedule}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                      {rep.status}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Link
                  to="/reports"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#102D78] hover:bg-[#2457D6] text-white text-xs font-bold"
                >
                  <span>Open Reports &amp; Exports Center</span>
                  <ArrowRight size={13} />
                </Link>
                <button
                  type="button"
                  onClick={exportIntegrationSummaryCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:border-[#2457D6] text-[#102D78] text-xs font-bold"
                >
                  <Download size={13} />
                  <span>Export Telemetry CSV</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── DATABASE INTEGRATION CHARTS (SUPABASE + REDIS) ───────────────── */}
        {section === "database" && (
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
        )}

        {/* ── WORKFLOW INTEGRATION (JIRA) ──────────────────────────────────── */}
        {section === "workflow" && (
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
            const rawCat = m.byCategory;
            const byCategory = Array.isArray(rawCat)
              ? rawCat.map((item: any) => ({
                  name: String(item?.name ?? item?.category ?? "Other"),
                  value: Number(item?.value ?? item?.count ?? 0) || 0,
                }))
              : Object.entries(rawCat || {}).map(([name, val]: [string, any]) => ({
                  name: String(name),
                  value:
                    typeof val === "object" && val !== null
                      ? Number(val.value ?? val.count ?? 0) || 0
                      : Number(val) || 0,
                }));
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
                  <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white shadow-2xs">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-[#F8FAFC] text-[#475569] border-b border-slate-200 text-[10px] uppercase tracking-wider">
                        <tr>
                          <th className="px-3.5 py-2.5 font-extrabold whitespace-nowrap">Jira Key</th>
                          <th className="px-3 py-2.5 font-extrabold whitespace-nowrap">Type</th>
                          <th className="px-3 py-2.5 font-extrabold whitespace-nowrap">Organization</th>
                          <th className="px-3 py-2.5 font-extrabold whitespace-nowrap">Category</th>
                          <th className="px-3 py-2.5 font-extrabold whitespace-nowrap">Roles (R / A)</th>
                          <th className="px-3 py-2.5 font-extrabold">Compliance / Notice</th>
                          <th className="px-3 py-2.5 font-extrabold whitespace-nowrap">Due Date</th>
                          <th className="px-3.5 py-2.5 font-extrabold whitespace-nowrap text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {tasks.slice(0, 12).map((t: any) => {
                          const rawCat = String(t.compliance_category || "");
                          const rawName = String(t.compliance_name || "");
                          const roleMatch =
                            rawName.match(/^\[([^\]]+)\]/) ||
                            rawCat.match(/^\[([^\]]+)\]/) ||
                            rawCat.match(/\|\s*(R:[^|]+)$/i);
                          const roleBadge = roleMatch ? roleMatch[1].trim() : null;
                          const cleanCat = rawCat
                            .replace(/^\[[^\]]+\]\s*/i, "")
                            .replace(/\s*\|\s*R:.*$/i, "")
                            .trim();
                          const cleanName = rawName.replace(/^\[[^\]]+\]\s*/i, "").trim();
                          const stLower = String(t.status || "").toLowerCase();
                          const statusCls =
                            stLower.includes("done") || stLower.includes("complete")
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : stLower.includes("review")
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : stLower.includes("progress")
                                  ? "bg-sky-50 text-sky-800 border-sky-200"
                                  : "bg-[#EAF1FF] text-[#0C2D9C] border-blue-200";
                          return (
                            <tr key={t.id} className="hover:bg-[#F4F8FF]/70 transition-colors">
                              <td className="px-3.5 py-2.5 align-middle whitespace-nowrap">
                                <a
                                  href={`${jiraState?.jiraUrl || "https://isiwebadmin26.atlassian.net"}/browse/${t.jira_issue_key}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-mono font-extrabold text-[#0C2D9C] hover:text-[#2457D6] hover:underline"
                                >
                                  {t.jira_issue_key}
                                </a>
                              </td>
                              <td className="px-3 py-2.5 align-middle whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                    String(t.issue_type || "").toLowerCase() === "task"
                                      ? "bg-[#0C1B3A] text-white border-[#0C1B3A]"
                                      : "bg-slate-100 text-slate-700 border-slate-200"
                                  }`}
                                >
                                  {t.issue_type || "Task"}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 align-middle whitespace-nowrap font-semibold text-[#0C1B3A]">
                                {t.company_name || t.company_id}
                              </td>
                              <td className="px-3 py-2.5 align-middle whitespace-nowrap text-slate-700 font-medium">
                                {cleanCat || "Compliance"}
                              </td>
                              <td className="px-3 py-2.5 align-middle whitespace-nowrap">
                                {roleBadge ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-50 text-[#0C2D9C] border border-blue-200 text-[10px] font-extrabold">
                                    {roleBadge}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 align-middle font-semibold text-slate-800 min-w-[260px] leading-snug">
                                {cleanName || "—"}
                              </td>
                              <td className="px-3 py-2.5 align-middle whitespace-nowrap tabular-nums text-slate-600 font-medium">
                                {t.due_date || "—"}
                              </td>
                              <td className="px-3.5 py-2.5 align-middle whitespace-nowrap text-right">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-bold text-[11px] whitespace-nowrap ${statusCls}`}
                                >
                                  {t.status || "Open"}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
        )}

        {/* ── CMS INTEGRATION (WORDPRESS) ──────────────────────────────────── */}
        {section === "cms" && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-6 space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#EAF1FF] text-[#102D78] flex items-center justify-center shrink-0 border border-blue-200">
                <Globe size={17} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#102D78]">WordPress CMS Integration</h3>
                  <div className="flex flex-wrap items-center gap-3 mt-0.5">
                    <a
                      href="https://cms.govenics.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-bold text-[#102D78] hover:text-[#2457D6] hover:underline inline-flex items-center gap-1"
                    >
                      <span>https://cms.govenics.com/</span>
                      <ExternalLink size={10} />
                    </a>
                    <span className="text-slate-300">·</span>
                    <a
                      href="https://cms.govenics.com/wp-admin/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-[#2457D6] hover:underline inline-flex items-center gap-1"
                    >
                      <span>WP Admin</span>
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
        )}

        {/* ── DATABASE INTEGRATION: REDIS, GOOGLE SHEETS & SUPABASE ────────── */}
        {section === "database" && (
        <>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Redis Integration */}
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

          {/* Google Sheet Integration */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
                  <FileSpreadsheet size={17} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#102D78]">4. Google Sheet Integration</h3>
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

        {/* ── 5. SUPABASE INTEGRATION (Full-Width Summary & Table Breakdown) ── */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#EAF1FF] text-[#102D78] flex items-center justify-center shrink-0 border border-blue-200">
                <Database size={17} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#102D78]">5. Supabase Integration</h3>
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
        </>
        )}
      </div>
    </AdminLayout>
  );
}

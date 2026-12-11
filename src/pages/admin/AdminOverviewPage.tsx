import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";
import {
  RefreshCw, Users, ShieldCheck, UserCheck, UserX, KeyRound,
  Target, CalendarCheck, FileText, Eye, MousePointerClick, Globe,
  UserPlus, FileSpreadsheet, ArrowUpRight, Sparkles, Activity, Clock, AlertTriangle, BarChart3,
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell, Legend,
} from "recharts";

const CHART_COLORS = ["#102D78", "#2457D6", "#3B82F6", "#60A5FA", "#1D4ED8", "#93C5FD"];

function calcDeltaPct(curr: number, prev: number) {
  if (!prev) return curr > 0 ? "+100%" : "0%";
  const pct = Math.round(((curr - prev) / prev) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}%`;
}

export default function AdminOverviewPage() {
  const { adminFetch, admin } = useAdminAuth();
  const navigate = useNavigate();
  const [range, setRange] = useState("30d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [data, setData] = useState<any>(null);
  const [summary, setSummary] = useState<{
    compliances: number;
    upcoming: number;
    missed: number;
    analytics: number;
    complianceItems: any[];
  }>({ compliances: 0, upcoming: 0, missed: 0, analytics: 0, complianceItems: [] });
  const [activeSummaryTab, setActiveSummaryTab] = useState<"compliances" | "upcoming" | "missed" | "analytics" | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState<string>("");

  const load = async () => {
    setLoading(true);
    const qs = new URLSearchParams({ range });
    if (range === "custom" && fromDate && toDate) {
      qs.set("from", fromDate);
      qs.set("to", toDate);
    }
    const [r, sRes] = await Promise.all([
      adminFetch(`/api/admin/overview?${qs.toString()}`),
      adminFetch("/api/admin/header-summary"),
    ]);
    if (r.ok && r.data) {
      setData(r.data);
      setLastRefreshed(new Date().toLocaleTimeString());
    }
    if (sRes.ok && sRes.data) {
      setSummary({
        compliances: sRes.data.compliances ?? 0,
        upcoming: sRes.data.upcoming ?? 0,
        missed: sRes.data.missed ?? 0,
        analytics: sRes.data.analytics ?? 0,
        complianceItems: Array.isArray(sRes.data.complianceItems) ? sRes.data.complianceItems : [],
      });
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, [range]);

  const kpis = data?.kpis || {};
  const trends = data?.trends || [];
  const sources = data?.trafficSources || [];
  const geo = data?.geoDistribution || [];
  const topPages = data?.topPages || [];
  const leadStages = data?.leadConversionStages || [];
  const leadSources = data?.leadSources || [];
  const activities = data?.recentActivities || [];

  const kpiCards = [
    { label: "Total Registered Users", value: kpis.totalRegisteredUsers ?? 0, icon: Users, to: "/users" },
    { label: "Verified Users", value: kpis.verifiedUsers ?? 0, icon: ShieldCheck, to: "/users" },
    { label: "Active Users", value: kpis.activeUsers ?? 0, icon: UserCheck, to: "/users" },
    { label: "Suspended Users", value: kpis.suspendedUsers ?? 0, icon: UserX, to: "/users" },
    { label: "Total Administrators", value: kpis.totalAdministrators ?? 0, icon: KeyRound, to: "/roles" },
    {
      label: "Total Leads",
      value: kpis.totalLeads ?? 0,
      trend: calcDeltaPct(kpis.totalLeads ?? 0, kpis.previousPeriod?.leads ?? 0),
      sub: `Prev: ${kpis.previousPeriod?.leads ?? 0}`,
      icon: Target,
      to: "/leads",
    },
    { label: "Total Consultations", value: kpis.totalConsultations ?? 0, icon: CalendarCheck, to: "/consultations" },
    { label: "Total Applications", value: kpis.totalApplications ?? 0, icon: FileText, to: "/applications" },
    {
      label: "Website Page Views",
      value: kpis.websitePageViews ?? 0,
      trend: calcDeltaPct(kpis.websitePageViews ?? 0, kpis.previousPeriod?.pageViews ?? 0),
      sub: `Prev: ${kpis.previousPeriod?.pageViews ?? 0}`,
      icon: Eye,
      to: "/analytics",
    },
    { label: "CTA Interactions", value: kpis.ctaInteractions ?? 0, icon: MousePointerClick, to: "/analytics" },
  ];

  const topPageName = topPages[0]?.name || "—";
  const topSourceName = sources[0]?.name || "—";

  return (
    <AdminLayout title="Executive Overview">
      <div className="space-y-6">
        {/* Executive Welcome & Live Status */}
        <div className="rounded-xl bg-gradient-to-r from-[#102D78] to-[#2457D6] p-6 text-white shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider bg-white/15 px-2.5 py-0.5 rounded-full mb-2">
              <Globe size={12} />
              <span>GOVENICS Executive Command Center</span>
              <span className="inline-flex items-center gap-1 ml-1 text-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" /> Operational
              </span>
            </div>
            <h2 className="text-xl font-bold tracking-tight">
              Welcome back, {admin?.fullName || "Administrator"}
            </h2>
            <p className="text-xs text-blue-100 mt-1">
              {new Date().toLocaleDateString("en-IN", { weekday: "long", year: "numeric", month: "short", day: "numeric" })}
              {lastRefreshed ? ` · Last refreshed at ${lastRefreshed}` : ""} · Production telemetry (localhost excluded)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={load}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white text-[#102D78] text-xs font-bold shadow-xs hover:bg-[#EAF1FF] transition-colors"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh Live Data
            </button>
          </div>
        </div>

        {/* Live Compliance, Upcoming, Missed & Analytics Tabs (Between Welcome & Filter Bar) */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-2 space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {[
              { id: "compliances" as const, label: "Compliances", count: summary.compliances, icon: ShieldCheck },
              { id: "upcoming" as const, label: "Upcoming", count: summary.upcoming, icon: Clock },
              { id: "missed" as const, label: "Missed", count: summary.missed, icon: AlertTriangle },
              { id: "analytics" as const, label: "Analytics", count: summary.analytics, icon: BarChart3 },
            ].map((t) => {
              const Icon = t.icon;
              const active = activeSummaryTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveSummaryTab(active ? null : t.id)}
                  className={`flex items-center justify-between px-4 py-2.5 rounded-lg text-xs font-bold transition-all border ${
                    active
                      ? "bg-[#102D78] text-white border-[#102D78] shadow-xs"
                      : "bg-[#F5F7FB] dark:bg-slate-800 text-[#102D78] dark:text-slate-200 border-[#E2E8F0] hover:bg-[#EAF1FF]"
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Icon size={15} className={active ? "text-blue-200" : "text-[#2457D6]"} />
                    <span>{t.label}</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] tabular-nums ${
                      active ? "bg-white/20 text-white" : "bg-white text-[#102D78] border border-[#E2E8F0]"
                    }`}
                  >
                    {loading ? "—" : t.count}
                  </span>
                </button>
              );
            })}
          </div>

          {activeSummaryTab && (
            <div className="border-t border-[#E2E8F0] pt-3 px-2 pb-1">
              {activeSummaryTab === "analytics" ? (
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs py-2">
                  <div className="text-slate-600">
                    30-Day Production Page Views: <strong className="text-[#102D78] tabular-nums">{summary.analytics}</strong> ·
                    CTA Interactions: <strong className="text-[#102D78] tabular-nums">{kpis.ctaInteractions ?? 0}</strong> ·
                    Top Page: <strong className="text-[#102D78]">{topPageName}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate("/analytics")}
                    className="px-3 py-1.5 rounded-lg bg-[#2457D6] text-white font-semibold hover:bg-[#102D78]"
                  >
                    Open Full Analytics →
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto max-h-64 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr>
                        <th className="p-2.5">Compliance / Cycle</th>
                        <th className="p-2.5">Organization</th>
                        <th className="p-2.5">Category</th>
                        <th className="p-2.5">Due Date</th>
                        <th className="p-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {summary.complianceItems
                        .filter((item) =>
                          activeSummaryTab === "compliances"
                            ? true
                            : activeSummaryTab === "upcoming"
                            ? item.bucket === "upcoming"
                            : item.bucket === "missed"
                        )
                        .slice(0, 25)
                        .map((item, idx) => (
                          <tr key={item.id || idx}>
                            <td className="p-2.5 font-semibold text-[#102D78]">{item.title}</td>
                            <td className="p-2.5 text-slate-600">{item.company}</td>
                            <td className="p-2.5 text-slate-500">{item.category}</td>
                            <td className="p-2.5 font-medium">{item.dueDate}</td>
                            <td className="p-2.5">
                              <span className="px-2 py-0.5 rounded-full bg-[#EAF1FF] text-[#102D78] text-[10px] font-bold">
                                {item.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      {summary.complianceItems.filter((item) =>
                        activeSummaryTab === "compliances"
                          ? true
                          : activeSummaryTab === "upcoming"
                          ? item.bucket === "upcoming"
                          : item.bucket === "missed"
                      ).length === 0 && (
                        <tr>
                          <td colSpan={5} className="p-4 text-center text-slate-400">
                            No {activeSummaryTab} records found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Quick Actions & Filter Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "today", label: "Today" },
              { id: "7d", label: "7 Days" },
              { id: "30d", label: "30 Days" },
              { id: "90d", label: "90 Days" },
              { id: "custom", label: "Custom" },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setRange(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  range === f.id
                    ? "bg-[#102D78] text-white"
                    : "bg-[#F5F7FB] text-slate-700 hover:bg-[#EAF1FF] hover:text-[#102D78]"
                }`}
              >
                {f.label}
              </button>
            ))}
            {range === "custom" && (
              <div className="flex items-center gap-2 ml-1">
                <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="text-xs border border-[#E2E8F0] rounded-lg px-2 py-1" />
                <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="text-xs border border-[#E2E8F0] rounded-lg px-2 py-1" />
                <button onClick={load} className="px-3 py-1 bg-[#2457D6] text-white text-xs font-semibold rounded-lg">Apply</button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => navigate("/roles")} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-slate-700 hover:bg-[#EAF1FF] hover:text-[#102D78]">
              <UserPlus size={13} /> Add Admin
            </button>
            <button onClick={() => navigate("/leads")} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-slate-700 hover:bg-[#EAF1FF] hover:text-[#102D78]">
              <Target size={13} /> Review Leads
            </button>
            <button onClick={() => navigate("/consultations")} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-slate-700 hover:bg-[#EAF1FF] hover:text-[#102D78]">
              <CalendarCheck size={13} /> Enquiries
            </button>
            <button onClick={() => navigate("/reports")} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2457D6] text-white text-xs font-semibold hover:bg-[#102D78]">
              <FileSpreadsheet size={13} /> Executive Report
            </button>
          </div>
        </div>

        {/* 10 Click-to-Drill-Down KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {kpiCards.map((c) => {
            const Icon = c.icon;
            return (
              <button
                key={c.label}
                type="button"
                onClick={() => navigate(c.to)}
                className="text-left bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 p-4 hover:border-[#2457D6]/50 hover:shadow-md transition-all group"
              >
                <div className="flex items-center justify-between mb-2.5">
                  <span className="p-2 rounded-lg bg-[#EAF1FF] text-[#102D78]">
                    <Icon size={15} />
                  </span>
                  {c.trend ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EAF1FF] text-[#2457D6] tabular-nums">
                      {c.trend}
                    </span>
                  ) : (
                    <ArrowUpRight size={14} className="text-slate-300 group-hover:text-[#2457D6] transition-colors" />
                  )}
                </div>
                <div className="text-2xl font-bold text-[#102D78] dark:text-blue-400 tabular-nums">
                  {loading ? "—" : c.value}
                </div>
                <div className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5">{c.label}</div>
                {c.sub && <div className="text-[10px] text-slate-400 mt-1 tabular-nums">{c.sub}</div>}
              </button>
            );
          })}
        </div>

        {/* Compact Executive Insights Bar */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 font-bold text-[#102D78] dark:text-blue-300">
            <Sparkles size={15} className="text-[#2457D6]" />
            <span>Executive Insights:</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-300">
            <span>Top Source: <strong className="text-[#102D78]">{topSourceName}</strong></span>
            <span>Top Page: <strong className="text-[#102D78]">{topPageName}</strong></span>
            <span>Suspended Accounts: <strong className="text-rose-600">{kpis.suspendedUsers ?? 0}</strong></span>
            <button onClick={() => navigate("/system-health")} className="inline-flex items-center gap-1 text-[#2457D6] font-semibold hover:underline">
              <Activity size={13} /> Inspect System Health
            </button>
          </div>
        </div>

        {/* Charts Row 1 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 p-5">
            <h3 className="text-sm font-bold text-[#102D78] dark:text-white mb-4">Website Traffic &amp; Engagement Trends</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Area type="monotone" dataKey="pageViews" stroke="#102D78" fill="#2457D6" fillOpacity={0.18} name="Page Views" />
                  <Area type="monotone" dataKey="cta" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.12} name="CTA Events" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 p-5">
            <h3 className="text-sm font-bold text-[#102D78] dark:text-white mb-4">Lead Generation, Consultations &amp; Registrations</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="leads" fill="#102D78" radius={[4, 4, 0, 0]} name="Leads" />
                  <Bar dataKey="consultations" fill="#2457D6" radius={[4, 4, 0, 0]} name="Consultations" />
                  <Bar dataKey="registrations" fill="#60A5FA" radius={[4, 4, 0, 0]} name="Registrations" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Charts Row 2 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 p-5">
            <h3 className="text-sm font-bold text-[#102D78] dark:text-white mb-4">Lead Conversion &amp; Registration Velocity</h3>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="leads" stroke="#102D78" strokeWidth={2.5} dot={{ r: 3 }} name="Leads" />
                  <Line type="monotone" dataKey="consultations" stroke="#2457D6" strokeWidth={2.5} dot={{ r: 3 }} name="Consultations" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 p-5">
            <h3 className="text-sm font-bold text-[#102D78] dark:text-white mb-4">Lead Pipeline Distribution</h3>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={leadStages}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#2457D6" radius={[6, 6, 0, 0]} name="Leads" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Charts Row 3 */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 p-5">
            <h3 className="text-sm font-bold text-[#102D78] dark:text-white mb-4">Traffic Source Distribution</h3>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={sources} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                    {sources.map((_: any, idx: number) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 p-5">
            <h3 className="text-sm font-bold text-[#102D78] dark:text-white mb-4">Lead Source Breakdown</h3>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={leadSources} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={42} outerRadius={80} label>
                    {leadSources.map((_: any, idx: number) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 p-5">
            <h3 className="text-sm font-bold text-[#102D78] dark:text-white mb-4">Geographic Traffic Intelligence</h3>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={geo} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="name" type="category" width={100} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#2457D6" radius={[0, 4, 4, 0]} name="Visits" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Top Pages */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 p-5">
          <h3 className="text-sm font-bold text-[#102D78] dark:text-white mb-4">Top Performing Website Pages</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topPages} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="name" type="category" width={180} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#102D78" radius={[0, 4, 4, 0]} name="Page Views" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Activities */}
        <AdminDataTable
          title="Recent Administrative Activities"
          rows={activities}
          loading={loading}
          exportFilename="admin-recent-activities.csv"
          columns={[
            { key: "activity_id", label: "Activity ID" },
            { key: "admin_email", label: "Admin" },
            { key: "action", label: "Action" },
            { key: "module", label: "Module" },
            { key: "result", label: "Result" },
            { key: "description", label: "Description" },
            { key: "created_at", label: "Timestamp", render: (r) => new Date(r.created_at).toLocaleString() },
          ]}
        />
      </div>
    </AdminLayout>
  );
}

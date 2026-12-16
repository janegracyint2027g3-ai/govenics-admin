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
  ComposedChart, RadialBarChart, RadialBar,
  XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell, Legend,
} from "recharts";

const CHART_COLORS = ["#2457D6", "#0EA5E9", "#6366F1", "#10B981", "#F59E0B", "#EC4899"];
const ADMIN_TOOLTIP = {
  backgroundColor: "#0C1B3A",
  borderColor: "#1E3A8A",
  borderRadius: "10px",
  color: "#F8FAFC",
  fontSize: "12px",
};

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
    { label: "Total Registered Users", value: kpis.totalRegisteredUsers ?? 0, icon: Users, to: "/users", accent: "bg-[#102D78]", iconBg: "bg-[#EAF1FF] text-[#102D78]", cardTint: "bg-white" },
    { label: "Verified Users", value: kpis.verifiedUsers ?? 0, icon: ShieldCheck, to: "/users", accent: "bg-teal-600", iconBg: "bg-teal-50 text-teal-700", cardTint: "bg-teal-50/25" },
    { label: "Active Users", value: kpis.activeUsers ?? 0, icon: UserCheck, to: "/users", accent: "bg-[#2457D6]", iconBg: "bg-blue-50 text-[#2457D6]", cardTint: "bg-blue-50/25" },
    { label: "Suspended Users", value: kpis.suspendedUsers ?? 0, icon: UserX, to: "/users", accent: "bg-rose-600", iconBg: "bg-rose-50 text-rose-700", cardTint: "bg-rose-50/25" },
    { label: "Total Administrators", value: kpis.totalAdministrators ?? 0, icon: KeyRound, to: "/roles", accent: "bg-indigo-600", iconBg: "bg-indigo-50 text-indigo-700", cardTint: "bg-indigo-50/25" },
    {
      label: "Total Leads",
      value: kpis.totalLeads ?? 0,
      trend: calcDeltaPct(kpis.totalLeads ?? 0, kpis.previousPeriod?.leads ?? 0),
      sub: `Prev: ${kpis.previousPeriod?.leads ?? 0}`,
      icon: Target,
      to: "/leads",
      accent: "bg-[#102D78]",
      iconBg: "bg-[#EAF1FF] text-[#102D78]",
      cardTint: "bg-blue-50/20",
    },
    { label: "Total Consultations", value: kpis.totalConsultations ?? 0, icon: CalendarCheck, to: "/consultations", accent: "bg-sky-600", iconBg: "bg-sky-50 text-sky-700", cardTint: "bg-sky-50/25" },
    { label: "Total Applications", value: kpis.totalApplications ?? 0, icon: FileText, to: "/applications", accent: "bg-slate-700", iconBg: "bg-slate-100 text-slate-700", cardTint: "bg-slate-50/50" },
    {
      label: "Website Page Views",
      value: kpis.websitePageViews ?? 0,
      trend: calcDeltaPct(kpis.websitePageViews ?? 0, kpis.previousPeriod?.pageViews ?? 0),
      sub: `Prev: ${kpis.previousPeriod?.pageViews ?? 0}`,
      icon: Eye,
      to: "/analytics",
      accent: "bg-[#2457D6]",
      iconBg: "bg-[#EAF1FF] text-[#2457D6]",
      cardTint: "bg-blue-50/25",
    },
    { label: "CTA Interactions", value: kpis.ctaInteractions ?? 0, icon: MousePointerClick, to: "/analytics", accent: "bg-amber-500", iconBg: "bg-amber-50 text-amber-700", cardTint: "bg-amber-50/25" },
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
        <div className="bg-[#EEF3FB] dark:bg-slate-900 rounded-xl border border-blue-200/80 p-2.5 space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {[
              {
                id: "compliances" as const,
                label: "Compliances",
                count: summary.compliances,
                icon: ShieldCheck,
                idle: "bg-white border-slate-200 border-l-4 border-l-[#102D78] text-[#102D78] hover:bg-[#EAF1FF]",
                activeCls: "bg-[#102D78] text-white border-[#102D78] shadow-sm",
                iconIdle: "text-[#102D78]",
                badgeIdle: "bg-[#EAF1FF] text-[#102D78]",
              },
              {
                id: "upcoming" as const,
                label: "Upcoming",
                count: summary.upcoming,
                icon: Clock,
                idle: "bg-amber-50/70 border-amber-200 border-l-4 border-l-amber-500 text-amber-900 hover:bg-amber-100/70",
                activeCls: "bg-amber-600 text-white border-amber-600 shadow-sm",
                iconIdle: "text-amber-600",
                badgeIdle: "bg-white text-amber-800 border border-amber-200",
              },
              {
                id: "missed" as const,
                label: "Missed",
                count: summary.missed,
                icon: AlertTriangle,
                idle: "bg-rose-50/70 border-rose-200 border-l-4 border-l-rose-500 text-rose-900 hover:bg-rose-100/70",
                activeCls: "bg-rose-600 text-white border-rose-600 shadow-sm",
                iconIdle: "text-rose-600",
                badgeIdle: "bg-white text-rose-800 border border-rose-200",
              },
              {
                id: "analytics" as const,
                label: "Analytics",
                count: summary.analytics,
                icon: BarChart3,
                idle: "bg-indigo-50/70 border-indigo-200 border-l-4 border-l-[#2457D6] text-[#102D78] hover:bg-indigo-100/70",
                activeCls: "bg-[#2457D6] text-white border-[#2457D6] shadow-sm",
                iconIdle: "text-[#2457D6]",
                badgeIdle: "bg-white text-[#2457D6] border border-blue-200",
              },
            ].map((t, idx) => {
              const Icon = t.icon;
              const active = activeSummaryTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveSummaryTab(active ? null : t.id)}
                  style={{ animationDelay: `${idx * 50}ms` }}
                  className={`admin-summary-tab group flex items-center justify-between px-4 py-2.5 rounded-lg text-xs font-bold border ${
                    active ? t.activeCls : t.idle
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Icon size={15} className={`transition-transform duration-200 group-hover:scale-110 ${active ? "text-white" : t.iconIdle}`} />
                    <span>{t.label}</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] tabular-nums font-extrabold transition-transform duration-200 group-hover:scale-105 ${
                      active ? "bg-white/20 text-white" : t.badgeIdle
                    }`}
                  >
                    {loading ? "—" : t.count}
                  </span>
                </button>
              );
            })}
          </div>

          {activeSummaryTab && (
            <div className="border-t border-blue-200/70 pt-3 px-2 pb-2 space-y-3">
              {activeSummaryTab === "analytics" ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <div className="admin-stat-card bg-white dark:bg-slate-800 rounded-lg border border-blue-100 border-t-2 border-t-[#2457D6] p-3">
                      <div className="text-[11px] font-semibold text-slate-500">30-Day Page Views</div>
                      <div className="text-xl font-extrabold text-[#102D78] tabular-nums mt-0.5">{summary.analytics}</div>
                    </div>
                    <div className="admin-stat-card bg-white dark:bg-slate-800 rounded-lg border border-blue-100 border-t-2 border-t-indigo-500 p-3">
                      <div className="text-[11px] font-semibold text-slate-500">CTA Interactions</div>
                      <div className="text-xl font-extrabold text-[#102D78] tabular-nums mt-0.5">{kpis.ctaInteractions ?? 0}</div>
                    </div>
                    <div className="admin-stat-card bg-white dark:bg-slate-800 rounded-lg border border-blue-100 border-t-2 border-t-emerald-500 p-3">
                      <div className="text-[11px] font-semibold text-slate-500">Leads / Consultations</div>
                      <div className="text-xl font-extrabold text-[#102D78] tabular-nums mt-0.5">{kpis.totalLeads ?? 0} / {kpis.totalConsultations ?? 0}</div>
                    </div>
                    <div className="admin-stat-card bg-white dark:bg-slate-800 rounded-lg border border-blue-100 border-t-2 border-t-sky-500 p-3">
                      <div className="text-[11px] font-semibold text-slate-500">Top Performing Page</div>
                      <div className="text-sm font-extrabold text-[#102D78] truncate mt-1" title={topPageName}>{topPageName}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs py-2 bg-white dark:bg-slate-800 rounded-lg px-4 border border-blue-100">
                    <div className="text-slate-600">
                      Live production telemetry (localhost excluded) across all tracked GRC pages.
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate("/analytics")}
                      className="px-3 py-1.5 rounded-lg bg-[#2457D6] text-white font-semibold hover:bg-[#102D78]"
                    >
                      Open Full Analytics →
                    </button>
                  </div>
                </div>
              ) : activeSummaryTab === "compliances" ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <div className="admin-stat-card bg-white dark:bg-slate-800 rounded-lg border border-blue-100 border-t-2 border-t-[#102D78] p-3">
                      <div className="text-[11px] font-semibold text-slate-500">Total Obligations</div>
                      <div className="text-xl font-extrabold text-[#102D78] tabular-nums mt-0.5">{summary.compliances}</div>
                    </div>
                    <div className="admin-stat-card bg-white dark:bg-slate-800 rounded-lg border border-emerald-100 border-t-2 border-t-emerald-500 p-3">
                      <div className="text-[11px] font-semibold text-slate-500">Completed</div>
                      <div className="text-xl font-extrabold text-emerald-700 tabular-nums mt-0.5">
                        {summary.complianceItems.filter((i) => i.bucket === "completed").length}
                      </div>
                    </div>
                    <div className="admin-stat-card bg-white dark:bg-slate-800 rounded-lg border border-amber-100 border-t-2 border-t-amber-500 p-3">
                      <div className="text-[11px] font-semibold text-slate-500">Pending / Upcoming</div>
                      <div className="text-xl font-extrabold text-amber-700 tabular-nums mt-0.5">{summary.upcoming}</div>
                    </div>
                    <div className="admin-stat-card bg-white dark:bg-slate-800 rounded-lg border border-rose-100 border-t-2 border-t-rose-500 p-3">
                      <div className="text-[11px] font-semibold text-slate-500">Overdue / Missed</div>
                      <div className="text-xl font-extrabold text-rose-700 tabular-nums mt-0.5">{summary.missed}</div>
                    </div>
                  </div>
                  <div className="bg-white dark:bg-slate-800 rounded-lg border border-blue-100 p-3 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#102D78]">
                        All Registered Compliances by Organization &amp; Status ({summary.compliances})
                      </span>
                    </div>
                  <div className="overflow-x-auto max-h-64 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr>
                          <th className="p-2.5">Organization</th>
                          <th className="p-2.5">Compliance / Rule</th>
                          <th className="p-2.5">Category</th>
                          <th className="p-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {summary.complianceItems.slice(0, 25).map((item, idx) => (
                          <tr key={item.id || idx}>
                            <td className="p-2.5 font-semibold text-slate-700">{item.company}</td>
                            <td className="p-2.5 font-bold text-[#102D78]">{item.title}</td>
                            <td className="p-2.5 text-slate-500">{item.category}</td>
                            <td className="p-2.5">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  item.bucket === "completed"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : item.bucket === "missed"
                                    ? "bg-rose-50 text-rose-700"
                                    : "bg-[#EAF1FF] text-[#102D78]"
                                }`}
                              >
                                {item.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {activeSummaryTab === "upcoming" ? (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div className="admin-stat-card bg-white dark:bg-slate-800 rounded-lg border border-amber-200 border-t-2 border-t-amber-500 p-3">
                        <div className="text-[11px] font-semibold text-slate-500">Total Upcoming</div>
                        <div className="text-xl font-extrabold text-amber-700 tabular-nums mt-0.5">{summary.upcoming}</div>
                      </div>
                      <div className="admin-stat-card bg-white dark:bg-slate-800 rounded-lg border border-amber-200 border-t-2 border-t-orange-500 p-3">
                        <div className="text-[11px] font-semibold text-slate-500">Due Within 7 Days</div>
                        <div className="text-xl font-extrabold text-orange-700 tabular-nums mt-0.5">
                          {summary.complianceItems.filter((i) => {
                            if (i.bucket !== "upcoming" || !i.dueDate || i.dueDate === "—") return false;
                            const ms = new Date(i.dueDate).getTime();
                            const d = Number.isNaN(ms) ? null : Math.ceil((ms - Date.now()) / 86400000);
                            return d !== null && d >= 0 && d <= 7;
                          }).length}
                        </div>
                      </div>
                      <div className="admin-stat-card bg-white dark:bg-slate-800 rounded-lg border border-blue-100 border-t-2 border-t-[#2457D6] p-3">
                        <div className="text-[11px] font-semibold text-slate-500">Due Within 30 Days</div>
                        <div className="text-xl font-extrabold text-[#102D78] tabular-nums mt-0.5">
                          {summary.complianceItems.filter((i) => {
                            if (i.bucket !== "upcoming" || !i.dueDate || i.dueDate === "—") return false;
                            const ms = new Date(i.dueDate).getTime();
                            const d = Number.isNaN(ms) ? null : Math.ceil((ms - Date.now()) / 86400000);
                            return d !== null && d >= 0 && d <= 30;
                          }).length}
                        </div>
                      </div>
                      <div className="admin-stat-card bg-white dark:bg-slate-800 rounded-lg border border-blue-100 border-t-2 border-t-slate-500 p-3">
                        <div className="text-[11px] font-semibold text-slate-500">Organizations Covered</div>
                        <div className="text-xl font-extrabold text-[#102D78] tabular-nums mt-0.5">
                          {new Set(summary.complianceItems.filter((i) => i.bucket === "upcoming").map((i) => i.company).filter(Boolean)).size}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div className="admin-stat-card bg-white dark:bg-slate-800 rounded-lg border border-rose-200 border-t-2 border-t-rose-600 p-3">
                        <div className="text-[11px] font-semibold text-slate-500">Total Missed / Overdue</div>
                        <div className="text-xl font-extrabold text-rose-700 tabular-nums mt-0.5">{summary.missed}</div>
                      </div>
                      <div className="admin-stat-card bg-white dark:bg-slate-800 rounded-lg border border-rose-200 border-t-2 border-t-red-700 p-3">
                        <div className="text-[11px] font-semibold text-slate-500">Critical (&gt;30d Overdue)</div>
                        <div className="text-xl font-extrabold text-red-800 tabular-nums mt-0.5">
                          {summary.complianceItems.filter((i) => {
                            if (i.bucket !== "missed" || !i.dueDate || i.dueDate === "—") return false;
                            const ms = new Date(i.dueDate).getTime();
                            const d = Number.isNaN(ms) ? null : Math.ceil((ms - Date.now()) / 86400000);
                            return d !== null && d < -30;
                          }).length}
                        </div>
                      </div>
                      <div className="admin-stat-card bg-white dark:bg-slate-800 rounded-lg border border-rose-100 border-t-2 border-t-amber-500 p-3">
                        <div className="text-[11px] font-semibold text-slate-500">Organizations Impacted</div>
                        <div className="text-xl font-extrabold text-[#102D78] tabular-nums mt-0.5">
                          {new Set(summary.complianceItems.filter((i) => i.bucket === "missed").map((i) => i.company).filter(Boolean)).size}
                        </div>
                      </div>
                      <div className="admin-stat-card bg-white dark:bg-slate-800 rounded-lg border border-rose-100 border-t-2 border-t-[#2457D6] p-3">
                        <div className="text-[11px] font-semibold text-slate-500">Affected Categories</div>
                        <div className="text-xl font-extrabold text-[#102D78] tabular-nums mt-0.5">
                          {new Set(summary.complianceItems.filter((i) => i.bucket === "missed").map((i) => i.category).filter(Boolean)).size}
                        </div>
                      </div>
                    </div>
                  )}
                  <div
                    className={`rounded-lg border p-3 space-y-2.5 ${
                      activeSummaryTab === "missed"
                        ? "bg-rose-50/40 border-rose-200"
                        : "bg-amber-50/40 border-amber-200"
                    }`}
                  >
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={`font-bold ${
                        activeSummaryTab === "missed" ? "text-rose-800" : "text-amber-800"
                      }`}
                    >
                      {activeSummaryTab === "missed"
                        ? `Overdue / Missed Deadlines (${summary.missed})`
                        : `Upcoming Deadline Schedule — Sorted by Nearest Due Date (${summary.upcoming})`}
                    </span>
                  </div>
                  <div className="overflow-x-auto max-h-64 overflow-y-auto bg-white dark:bg-slate-800 rounded-lg border border-slate-200/70">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr>
                          <th className="p-2.5">Due Date</th>
                          <th className="p-2.5">Urgency</th>
                          <th className="p-2.5">Compliance / Cycle</th>
                          <th className="p-2.5">Organization</th>
                          <th className="p-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {summary.complianceItems
                          .filter((item) =>
                            activeSummaryTab === "upcoming"
                              ? item.bucket === "upcoming"
                              : item.bucket === "missed"
                          )
                          .sort((a, b) => String(a.dueDate || "").localeCompare(String(b.dueDate || "")))
                          .slice(0, 25)
                          .map((item, idx) => {
                            const dueMs = item.dueDate && item.dueDate !== "—" ? new Date(item.dueDate).getTime() : NaN;
                            const diffDays = Number.isNaN(dueMs)
                              ? null
                              : Math.ceil((dueMs - Date.now()) / (1000 * 60 * 60 * 24));
                            const urgencyLabel =
                              diffDays === null
                                ? "Scheduled"
                                : diffDays < 0
                                ? `${Math.abs(diffDays)}d overdue`
                                : diffDays === 0
                                ? "Due Today"
                                : `In ${diffDays}d`;

                            return (
                              <tr key={item.id || idx}>
                                <td className="p-2.5 font-bold tabular-nums text-slate-800">{item.dueDate}</td>
                                <td className="p-2.5">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                                      activeSummaryTab === "missed"
                                        ? "bg-rose-100 text-rose-800"
                                        : diffDays !== null && diffDays <= 7
                                        ? "bg-amber-100 text-amber-800"
                                        : "bg-blue-50 text-[#102D78]"
                                    }`}
                                  >
                                    {urgencyLabel}
                                  </span>
                                </td>
                                <td className="p-2.5 font-semibold text-[#102D78]">{item.title}</td>
                                <td className="p-2.5 text-slate-600">{item.company}</td>
                                <td className="p-2.5 text-slate-600">{item.status}</td>
                              </tr>
                            );
                          })}
                        {summary.complianceItems.filter((item) =>
                          activeSummaryTab === "upcoming"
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
                </div>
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
          {kpiCards.map((c, idx) => {
            const Icon = c.icon;
            return (
              <button
                key={c.label}
                type="button"
                onClick={() => navigate(c.to)}
                style={{ animationDelay: `${idx * 45}ms` }}
                className={`admin-stat-card text-left ${c.cardTint} dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 p-4 hover:border-[#2457D6]/60 group`}
              >
                <div className={`absolute inset-x-0 top-0 h-1 ${c.accent} transition-all duration-300 group-hover:h-1.5`} />
                <div className="flex items-center justify-between mb-2.5 pt-0.5">
                  <span className={`p-2 rounded-lg ${c.iconBg} transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-3`}>
                    <Icon size={15} />
                  </span>
                  {c.trend ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EAF1FF] text-[#2457D6] tabular-nums transition-transform duration-200 group-hover:scale-105">
                      {c.trend}
                    </span>
                  ) : (
                    <ArrowUpRight size={14} className="text-slate-300 group-hover:text-[#2457D6] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-200" />
                  )}
                </div>
                <div className="text-2xl font-bold text-[#102D78] dark:text-blue-400 tabular-nums transition-colors">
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

        {/* Compliance Admin Executive Charts (Asymmetric Bento Layout) */}
        {(() => {
          const completedC = summary.complianceItems.filter((i) => i.bucket === "completed").length;
          const upcomingC = summary.upcoming;
          const missedC = summary.missed;
          const totalC = completedC + upcomingC + missedC;
          const readinessPct = totalC > 0 ? Math.round((completedC / totalC) * 100) : 0;
          const complianceStatusDist = [
            { name: "Completed", value: completedC },
            { name: "Upcoming", value: upcomingC },
            { name: "Missed / Overdue", value: missedC },
          ].filter((d) => d.value > 0);

          const catMap: Record<string, number> = {};
          summary.complianceItems.forEach((i) => {
            const cat = (i.category || "General").slice(0, 24);
            catMap[cat] = (catMap[cat] || 0) + 1;
          });
          const complianceByCat = Object.entries(catMap)
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 8);

          const verifiedU = Number(kpis.verifiedUsers ?? 0);
          const totalU = Number(kpis.totalUsers ?? 0);
          const suspendedU = Number(kpis.suspendedUsers ?? 0);
          const unverifiedU = Math.max(0, totalU - verifiedU - suspendedU);
          const userHealthDist = [
            { name: "Verified", value: verifiedU },
            { name: "Pending", value: unverifiedU },
            { name: "Suspended", value: suspendedU },
            { name: "Admins", value: Number(kpis.totalAdmins ?? 0) },
          ].filter((d) => d.value > 0);

          const modMap: Record<string, number> = {};
          activities.forEach((a: any) => {
            const m = a.module || "System";
            modMap[m] = (modMap[m] || 0) + 1;
          });
          const activityByModule = Object.entries(modMap)
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 6);

          return (
            <div className="space-y-6">
              {/* Row 1 (4 / 8): Compliance Readiness Gauge + Category Exposure */}
              <div className="grid grid-cols-12 gap-5">
                <div className="col-span-12 lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-2xs flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#102D78] dark:text-white">Platform Compliance Readiness</h3>
                      <p className="text-[11px] text-slate-500">Across {summary.compliances} tracked obligations</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#EAF1FF] text-[#102D78] text-[10px] font-bold">
                      Live GRC
                    </span>
                  </div>
                  <div className="h-48 relative">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadialBarChart
                        cx="50%"
                        cy="72%"
                        innerRadius="68%"
                        outerRadius="100%"
                        startAngle={180}
                        endAngle={0}
                        data={[{ name: "Readiness", value: readinessPct, fill: readinessPct >= 70 ? "#10B981" : "#2457D6" }]}
                      >
                        <RadialBar background={{ fill: "#E2E8F0" }} dataKey="value" cornerRadius={10} />
                        <Tooltip contentStyle={ADMIN_TOOLTIP} />
                      </RadialBarChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-x-0 bottom-4 text-center">
                      <div className="text-3xl font-black text-[#102D78] dark:text-white tabular-nums">{readinessPct}%</div>
                      <div className="text-[11px] text-slate-500">{completedC} completed · {upcomingC} upcoming</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-center text-[11px]">
                    <div><div className="font-black text-emerald-700">{completedC}</div><div className="text-[10px] text-slate-500">Completed</div></div>
                    <div><div className="font-black text-amber-700">{upcomingC}</div><div className="text-[10px] text-slate-500">Upcoming</div></div>
                    <div><div className="font-black text-rose-700">{missedC}</div><div className="text-[10px] text-slate-500">Missed</div></div>
                  </div>
                </div>

                <div className="col-span-12 lg:col-span-8 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-2xs">
                  <h3 className="text-sm font-extrabold text-[#102D78] dark:text-white">Obligations by Compliance Category</h3>
                  <p className="text-[11px] text-slate-500 mb-3">Statutory distribution across active customer organizations</p>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={complianceByCat} layout="vertical">
                        <defs>
                          <linearGradient id="adminCatBar" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stopColor="#102D78" />
                            <stop offset="100%" stopColor="#0EA5E9" />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis type="number" tick={{ fontSize: 11 }} />
                        <YAxis dataKey="name" type="category" width={145} tick={{ fontSize: 10 }} />
                        <Tooltip contentStyle={ADMIN_TOOLTIP} />
                        <Bar dataKey="value" fill="url(#adminCatBar)" radius={[0, 6, 6, 0]} name="Obligations" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Row 2 (7 / 5): Website Traffic Curve + Lead & Registration Velocity */}
              <div className="grid grid-cols-12 gap-5">
                <div className="col-span-12 lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-2xs">
                  <h3 className="text-sm font-extrabold text-[#102D78] dark:text-white">Website Traffic &amp; Engagement Trends</h3>
                  <p className="text-[11px] text-slate-500 mb-3">Production page views &amp; CTA interactions (localhost excluded)</p>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trends}>
                        <defs>
                          <linearGradient id="admPvGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#2457D6" stopOpacity={0.4} />
                            <stop offset="95%" stopColor="#2457D6" stopOpacity={0.04} />
                          </linearGradient>
                          <linearGradient id="admCtaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#0EA5E9" stopOpacity={0.4} />
                            <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0.04} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip contentStyle={ADMIN_TOOLTIP} />
                        <Legend />
                        <Area type="monotone" dataKey="pageViews" stroke="#2457D6" strokeWidth={2.5} fill="url(#admPvGrad)" name="Page Views" />
                        <Area type="monotone" dataKey="cta" stroke="#0EA5E9" strokeWidth={2} fill="url(#admCtaGrad)" name="CTA Events" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="col-span-12 lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-2xs">
                  <h3 className="text-sm font-extrabold text-[#102D78] dark:text-white">Lead, Consultation &amp; Registration Velocity</h3>
                  <p className="text-[11px] text-slate-500 mb-3">Combined conversion momentum</p>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={trends}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip contentStyle={ADMIN_TOOLTIP} />
                        <Legend />
                        <Bar dataKey="leads" fill="#102D78" radius={[4, 4, 0, 0]} name="Leads" />
                        <Bar dataKey="registrations" fill="#10B981" radius={[4, 4, 0, 0]} name="Registrations" />
                        <Line type="monotone" dataKey="consultations" stroke="#F59E0B" strokeWidth={2.5} dot={{ r: 3 }} name="Consultations" />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Row 3 (5 / 4 / 3): Top Pages + Geographic Traffic + Compliance Donut */}
              <div className="grid grid-cols-12 gap-5">
                <div className="col-span-12 lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-2xs">
                  <h3 className="text-sm font-extrabold text-[#102D78] dark:text-white mb-3">Top Performing Website Pages</h3>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={topPages} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis type="number" tick={{ fontSize: 11 }} />
                        <YAxis dataKey="name" type="category" width={150} tick={{ fontSize: 10 }} />
                        <Tooltip contentStyle={ADMIN_TOOLTIP} />
                        <Bar dataKey="value" fill="#6366F1" radius={[0, 6, 6, 0]} name="Page Views" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="col-span-12 sm:col-span-6 lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-2xs">
                  <h3 className="text-sm font-extrabold text-[#102D78] dark:text-white mb-3">Geographic Traffic Intelligence</h3>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={geo} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis type="number" tick={{ fontSize: 11 }} />
                        <YAxis dataKey="name" type="category" width={100} tick={{ fontSize: 10 }} />
                        <Tooltip contentStyle={ADMIN_TOOLTIP} />
                        <Bar dataKey="value" fill="#0EA5E9" radius={[0, 6, 6, 0]} name="Visits" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="col-span-12 sm:col-span-6 lg:col-span-3 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-2xs">
                  <h3 className="text-sm font-extrabold text-[#102D78] dark:text-white mb-3">Compliance Status Mix</h3>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={complianceStatusDist} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={68} paddingAngle={3} label>
                          {complianceStatusDist.map((entry) => (
                            <Cell
                              key={entry.name}
                              fill={entry.name === "Completed" ? "#10B981" : entry.name === "Upcoming" ? "#F59E0B" : "#EF4444"}
                            />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={ADMIN_TOOLTIP} />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Row 4 (6 / 6): Lead Pipeline + User Account Health & Sources + Admin Activity */}
              <div className="grid grid-cols-12 gap-5">
                <div className="col-span-12 lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-2xs">
                  <h3 className="text-sm font-extrabold text-[#102D78] dark:text-white mb-3">Lead Pipeline Distribution</h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={leadStages}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip contentStyle={ADMIN_TOOLTIP} />
                        <Bar dataKey="value" radius={[6, 6, 0, 0]} name="Leads">
                          {leadStages.map((_: any, idx: number) => (
                            <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="col-span-12 sm:col-span-6 lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-2xs">
                  <h3 className="text-sm font-extrabold text-[#102D78] dark:text-white mb-3">User Verification &amp; Health</h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={userHealthDist} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={38} outerRadius={68} paddingAngle={3} label>
                          {userHealthDist.map((_, idx) => (
                            <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={ADMIN_TOOLTIP} />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="col-span-12 sm:col-span-6 lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-2xs">
                  <h3 className="text-sm font-extrabold text-[#102D78] dark:text-white mb-3">Admin Activity by Module</h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={activityByModule}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip contentStyle={ADMIN_TOOLTIP} />
                        <Bar dataKey="value" fill="#102D78" radius={[6, 6, 0, 0]} name="Events" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Row 5 (6 / 6): Traffic Sources & Lead Sources */}
              <div className="grid grid-cols-12 gap-5">
                <div className="col-span-12 lg:col-span-6 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-2xs">
                  <h3 className="text-sm font-extrabold text-[#102D78] dark:text-white mb-3">Traffic Source Distribution</h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={sources} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={75} paddingAngle={2} label>
                          {sources.map((_: any, idx: number) => (
                            <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={ADMIN_TOOLTIP} />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="col-span-12 lg:col-span-6 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-2xs">
                  <h3 className="text-sm font-extrabold text-[#102D78] dark:text-white mb-3">Lead Source Breakdown</h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={leadSources} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={42} outerRadius={75} paddingAngle={3} label>
                          {leadSources.map((_: any, idx: number) => (
                            <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={ADMIN_TOOLTIP} />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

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

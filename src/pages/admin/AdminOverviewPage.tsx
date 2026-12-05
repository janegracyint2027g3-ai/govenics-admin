import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";
import {
  RefreshCw, Users, ShieldCheck, UserCheck, UserX, KeyRound,
  Target, CalendarCheck, FileText, Eye, MousePointerClick, Globe,
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell, Legend,
} from "recharts";

const CHART_COLORS = ["#0C2D9C", "#2563EB", "#4F46E5", "#3B82F6", "#6366F1", "#1D4ED8"];

export default function AdminOverviewPage() {
  const { adminFetch } = useAdminAuth();
  const [range, setRange] = useState("30d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const qs = new URLSearchParams({ range });
    if (range === "custom" && fromDate && toDate) {
      qs.set("from", fromDate);
      qs.set("to", toDate);
    }
    const r = await adminFetch(`/api/admin/overview?${qs.toString()}`);
    if (r.ok && r.data) setData(r.data);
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
    { label: "Total Registered Users", value: kpis.totalRegisteredUsers ?? 0, icon: Users },
    { label: "Verified Users", value: kpis.verifiedUsers ?? 0, icon: ShieldCheck },
    { label: "Active Users", value: kpis.activeUsers ?? 0, icon: UserCheck },
    { label: "Suspended Users", value: kpis.suspendedUsers ?? 0, icon: UserX },
    { label: "Total Administrators", value: kpis.totalAdministrators ?? 0, icon: KeyRound },
    { label: "Total Leads", value: kpis.totalLeads ?? 0, sub: `Prev period: ${kpis.previousPeriod?.leads ?? 0}`, icon: Target },
    { label: "Total Consultations", value: kpis.totalConsultations ?? 0, icon: CalendarCheck },
    { label: "Total Applications", value: kpis.totalApplications ?? 0, icon: FileText },
    { label: "Website Page Views", value: kpis.websitePageViews ?? 0, sub: `Prev period: ${kpis.previousPeriod?.pageViews ?? 0}`, icon: Eye },
    { label: "CTA Interactions", value: kpis.ctaInteractions ?? 0, icon: MousePointerClick },
  ];

  return (
    <AdminLayout title="Overview">
      <div className="space-y-6">
        {/* Live Production Source Banner */}
        <div className="rounded-2xl bg-gradient-to-r from-[#0C2D9C] via-[#2563EB] to-[#4F46E5] p-5 text-white shadow-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider bg-white/15 px-2.5 py-0.5 rounded-full mb-1.5">
              <Globe size={12} /> Live Production Telemetry
            </div>
            <h2 className="text-lg sm:text-xl font-bold">GOVENICS Executive Command Overview</h2>
            <p className="text-xs text-blue-100 mt-0.5">
              Real-time analytics, leads &amp; sessions collected from govenics.com and govnics-murex.vercel.app (localhost excluded)
            </p>
          </div>
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-[#0C2D9C] text-xs font-bold shadow-sm hover:bg-blue-50 self-start sm:self-auto"
          >
            <RefreshCw size={13} /> Refresh Live Data
          </button>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm">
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
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                  range === f.id
                    ? "bg-gradient-to-r from-[#0C2D9C] to-[#4F46E5] text-white shadow-sm"
                    : "bg-[#F8FAFC] text-slate-700 hover:bg-blue-50"
                }`}
              >
                {f.label}
              </button>
            ))}
            {range === "custom" && (
              <div className="flex items-center gap-2 ml-2">
                <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="text-xs border rounded-lg px-2 py-1" />
                <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="text-xs border rounded-lg px-2 py-1" />
                <button onClick={load} className="px-3 py-1 bg-[#2563EB] text-white text-xs rounded-lg">Apply</button>
              </div>
            )}
          </div>
          <span className="text-xs text-slate-500">Showing live Supabase &amp; Redis telemetry</span>
        </div>

        {/* 10 KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {kpiCards.map((c) => {
            const Icon = c.icon;
            return (
              <div
                key={c.label}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-4 shadow-sm hover:shadow-md hover:border-blue-200 transition-all"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="p-2 rounded-xl bg-blue-50 text-[#0C2D9C]">
                    <Icon size={15} />
                  </span>
                  {c.sub && <span className="text-[10px] font-medium text-slate-400">{c.sub}</span>}
                </div>
                <div className="text-2xl font-bold text-[#0C2D9C] dark:text-blue-400">{loading ? "—" : c.value}</div>
                <div className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5">{c.label}</div>
              </div>
            );
          })}
        </div>

        {/* Charts Row 1: Traffic & CTA Area + Lead/Consult/Reg Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-sm">
            <h3 className="text-sm font-bold mb-4">Website Traffic &amp; CTA Trends</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Area type="monotone" dataKey="pageViews" stroke="#0C2D9C" fill="#2563EB" fillOpacity={0.2} name="Page Views" />
                  <Area type="monotone" dataKey="cta" stroke="#4F46E5" fill="#4F46E5" fillOpacity={0.15} name="CTA Events" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-sm">
            <h3 className="text-sm font-bold mb-4">Lead Generation, Consultations &amp; Registrations</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="leads" fill="#0C2D9C" radius={[4, 4, 0, 0]} name="Leads" />
                  <Bar dataKey="consultations" fill="#2563EB" radius={[4, 4, 0, 0]} name="Consultations" />
                  <Bar dataKey="registrations" fill="#4F46E5" radius={[4, 4, 0, 0]} name="Registrations" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Charts Row 2: Lead Conversion Trends (Line) + Lead Stage Funnel (Bar) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-sm">
            <h3 className="text-sm font-bold mb-4">Lead Conversion &amp; Registration Velocity</h3>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="leads" stroke="#0C2D9C" strokeWidth={2.5} dot={{ r: 3 }} name="Leads" />
                  <Line type="monotone" dataKey="consultations" stroke="#2563EB" strokeWidth={2.5} dot={{ r: 3 }} name="Consultations" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-sm">
            <h3 className="text-sm font-bold mb-4">Lead Pipeline Stages</h3>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={leadStages}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#4F46E5" radius={[6, 6, 0, 0]} name="Leads" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Charts Row 3: Traffic Sources (Pie), Lead Sources (Donut), Top Pages & Geo */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-sm">
            <h3 className="text-sm font-bold mb-4">Traffic Source Distribution</h3>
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

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-sm">
            <h3 className="text-sm font-bold mb-4">Lead Source Breakdown</h3>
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

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-sm">
            <h3 className="text-sm font-bold mb-4">Geographic Traffic Distribution</h3>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={geo} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="name" type="category" width={100} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#2563EB" radius={[0, 4, 4, 0]} name="Visits" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Top Pages Bar Chart */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 shadow-sm">
          <h3 className="text-sm font-bold mb-4">Top Visited Pages (govenics.com &amp; govnics-murex.vercel.app)</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topPages} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="name" type="category" width={180} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#0C2D9C" radius={[0, 4, 4, 0]} name="Page Views" />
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

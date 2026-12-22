import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { Globe, RefreshCw } from "lucide-react";

const COLORS = ["#08142E", "#0C1B3A", "#102D78", "#2457D6", "#3B82F6", "#0EA5E9", "#60A5FA", "#93C5FD"];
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

export default function AdminAnalyticsPage() {
  const { adminFetch } = useAdminAuth();
  const [data, setData] = useState<any>(null);
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"daily" | "weekly" | "monthly">("daily");
  const [section, setSection] = useState<"traffic" | "acquisition" | "funnel" | "reports">("traffic");

  const load = async () => {
    setLoading(true);
    const [aRes, oRes] = await Promise.all([
      adminFetch("/api/admin/analytics"),
      adminFetch("/api/admin/overview?range=30d"),
    ]);
    if (aRes.ok && aRes.data) setData(aRes.data);
    if (oRes.ok && oRes.data) setOverview(oRes.data);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const s = data?.summary || {};
  const pages = data?.popularPages || [];
  const reports = data?.reports?.[tab] || [];
  const trends = overview?.trends || [];
  const sources = overview?.trafficSources || [];
  const geo = overview?.geoDistribution || [];
  const totalVisitors = s.totalVisitors ?? 0;
  const totalLeads = overview?.kpis?.totalLeads ?? 0;
  const totalConsults = overview?.kpis?.totalConsultations ?? 0;
  const conversionRate = totalVisitors > 0 ? ((totalLeads / totalVisitors) * 100).toFixed(2) : "0.00";

  const funnelData = [
    { stage: "Website Visitors", count: totalVisitors },
    { stage: "CTA Interactions", count: s.ctaClicks ?? 0 },
    { stage: "Captured Leads", count: totalLeads },
    { stage: "Consultations", count: totalConsults },
  ];

  const kpis = [
    { label: "Total Visitors", value: s.totalVisitors ?? 0 },
    { label: "Unique Visitors", value: s.uniqueVisitors ?? 0 },
    { label: "Page Views", value: s.pageViews ?? 0 },
    { label: "Sessions", value: s.sessions ?? 0 },
    { label: "Bounce Rate", value: `${s.bounceRatePct ?? 0}%` },
    { label: "Avg Session Duration", value: s.avgSessionDuration || "—" },
    { label: "CTA Clicks", value: s.ctaClicks ?? 0 },
    { label: "Lead Conversion Rate", value: `${conversionRate}%` },
  ];

  return (
    <AdminLayout title="Website Analytics">
      <div className="space-y-6">
        {/* Header Bar */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Globe size={15} className="text-[#2457D6]" />
            <span className="font-semibold text-[#102D78]">Digital Intelligence Center</span>
            <span>· Production Telemetry (Localhost Excluded)</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(["traffic", "acquisition", "funnel", "reports"] as const).map((sec) => (
              <button
                key={sec}
                onClick={() => setSection(sec)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                  section === sec ? "bg-[#102D78] text-white" : "bg-[#F5F7FB] text-slate-700 hover:bg-[#EAF1FF]"
                }`}
              >
                {sec}
              </button>
            ))}
            <button
              onClick={load}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold hover:bg-slate-50"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
            </button>
          </div>
        </div>

        {/* 8 KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {kpis.map((k) => (
            <div key={k.label} className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
              <div className="text-2xl font-bold text-[#102D78] dark:text-blue-400 tabular-nums">
                {loading ? "—" : k.value}
              </div>
              <div className="text-xs text-slate-600 mt-1">{k.label}</div>
            </div>
          ))}
        </div>

        {section === "traffic" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
                <h3 className="text-sm font-bold text-[#102D78] mb-4">Traffic &amp; Engagement Trends (30d)</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trends} syncId="analytics-timeline">
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip {...BLUE_TOOLTIP_PROPS} />
                      <Legend />
                      <Area type="monotone" dataKey="pageViews" stroke="#102D78" fill="#2457D6" fillOpacity={0.22} name="Page Views" />
                      <Area type="monotone" dataKey="cta" stroke="#0EA5E9" fill="#0EA5E9" fillOpacity={0.16} name="CTA Clicks" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
                <h3 className="text-sm font-bold text-[#102D78] mb-4">Most Visited Pages (Production Only)</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={pages}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="page" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="views" fill="#2457D6" radius={[4, 4, 0, 0]} name="Views" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
                <h3 className="text-sm font-bold text-[#102D78] mb-4">Lead, Consultation &amp; Registration Velocity (30d)</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trends} syncId="analytics-timeline">
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip {...BLUE_TOOLTIP_PROPS} />
                      <Legend />
                      <Line type="monotone" dataKey="leads" stroke="#0C1B3A" strokeWidth={2.5} dot={{ r: 2.5 }} name="Leads" />
                      <Line type="monotone" dataKey="consultations" stroke="#2457D6" strokeWidth={2.5} dot={{ r: 2.5 }} name="Consultations" />
                      <Line type="monotone" dataKey="registrations" stroke="#0EA5E9" strokeWidth={2} dot={{ r: 2 }} name="Registrations" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
                <h3 className="text-sm font-bold text-[#102D78] mb-4">Visitor &amp; Engagement Mix</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[
                        { metric: "Total Visitors", value: s.totalVisitors ?? 0 },
                        { metric: "Unique Visitors", value: s.uniqueVisitors ?? 0 },
                        { metric: "Sessions", value: s.sessions ?? 0 },
                        { metric: "CTA Clicks", value: s.ctaClicks ?? 0 },
                      ]}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="metric" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="value" fill="#102D78" radius={[6, 6, 0, 0]} name="Count" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}

        {section === "acquisition" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
                <h3 className="text-sm font-bold text-[#102D78] mb-4">Acquisition &amp; Traffic Sources</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={sources} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={85} label>
                        {sources.map((_: any, idx: number) => (
                          <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
                <h3 className="text-sm font-bold text-[#102D78] mb-4">Geographic Intelligence</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={geo} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="value" fill="#102D78" radius={[0, 4, 4, 0]} name="Visits" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
                <h3 className="text-sm font-bold text-[#102D78] mb-4">Lead Source Breakdown</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={overview?.leadSources || []} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={42} outerRadius={85} label>
                        {(overview?.leadSources || []).map((_: any, idx: number) => (
                          <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
                <h3 className="text-sm font-bold text-[#102D78] mb-4">Lead Pipeline Distribution</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview?.leadStages || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="value" fill="#2457D6" radius={[6, 6, 0, 0]} name="Leads" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}

        {section === "funnel" && (
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5 space-y-5">
            <h3 className="text-sm font-bold text-[#102D78]">Interactive Conversion Funnel</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              {funnelData.map((step, idx) => {
                const prev = idx > 0 ? funnelData[idx - 1].count : step.count;
                const pct = prev > 0 ? Math.round((step.count / prev) * 100) : 0;
                return (
                  <div key={step.stage} className="p-4 rounded-xl bg-[#F5F7FB] border border-[#E2E8F0]">
                    <div className="text-[11px] font-bold uppercase text-slate-500">{step.stage}</div>
                    <div className="text-2xl font-bold text-[#102D78] mt-1 tabular-nums">{step.count}</div>
                    <div className="text-[11px] text-[#2457D6] font-semibold mt-1">
                      {idx === 0 ? "100% Baseline" : `${pct}% from previous stage`}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnelData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="stage" type="category" width={135} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#2457D6" radius={[0, 6, 6, 0]} name="Count" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {section === "reports" && (
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-bold text-[#102D78] mb-4">
              {tab.charAt(0).toUpperCase() + tab.slice(1)} Report Metrics Trend
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[...reports].reverse()}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    dataKey={(r: any) => r.report_date || r.week_period || r.month_label || "Period"}
                    tick={{ fontSize: 10 }}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="inbound_leads" fill="#102D78" radius={[4, 4, 0, 0]} name="Inbound Leads" />
                  <Bar dataKey="audit_consultations" fill="#2457D6" radius={[4, 4, 0, 0]} name="Consultations" />
                  <Bar dataKey="strategy_sessions" fill="#60A5FA" radius={[4, 4, 0, 0]} name="Strategy Sessions" />
                  <Bar dataKey="registrations" fill="#0EA5E9" radius={[4, 4, 0, 0]} name="Registrations" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        <div className="flex gap-2">
          {(["daily", "weekly", "monthly"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                tab === t ? "bg-[#102D78] text-white" : "bg-white border border-[#E2E8F0] text-slate-700"
              }`}
            >
              {t} Reports
            </button>
          ))}
        </div>

        <AdminDataTable
          title={`${tab.toUpperCase()} Automated Reports`}
          rows={reports}
          loading={loading}
          exportFilename={`govenics-${tab}-reports.csv`}
          columns={[
            { key: "period", label: "Period", render: (r) => r.report_date || r.week_period || r.month_label || "—" },
            { key: "inbound_leads", label: "Inbound Leads" },
            { key: "audit_consultations", label: "Consultations" },
            { key: "strategy_sessions", label: "Strategy Sessions" },
            { key: "registrations", label: "Registrations" },
            { key: "created_at", label: "Generated", render: (r) => new Date(r.created_at).toLocaleString() },
          ]}
        />
      </div>
    </AdminLayout>
  );
}

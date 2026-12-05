import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

export default function AdminAnalyticsPage() {
  const { adminFetch } = useAdminAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"daily" | "weekly" | "monthly">("daily");

  useEffect(() => {
    (async () => {
      setLoading(true);
      const r = await adminFetch("/api/admin/analytics");
      if (r.ok && r.data) setData(r.data);
      setLoading(false);
    })();
  }, []);

  const s = data?.summary || {};
  const pages = data?.popularPages || [];
  const reports = data?.reports?.[tab] || [];

  return (
    <AdminLayout title="Website Analytics">
      <div className="space-y-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { label: "Total Visitors", value: s.totalVisitors ?? 0 },
            { label: "Unique Visitors", value: s.uniqueVisitors ?? 0 },
            { label: "Page Views", value: s.pageViews ?? 0 },
            { label: "Sessions", value: s.sessions ?? 0 },
            { label: "Bounce Rate", value: `${s.bounceRatePct ?? 0}%` },
            { label: "CTA Clicks", value: s.ctaClicks ?? 0 },
          ].map((k) => (
            <div key={k.label} className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-4 shadow-sm">
              <div className="text-2xl font-bold text-[#0C2D9C]">{loading ? "—" : k.value}</div>
              <div className="text-xs text-slate-600 mt-1">{k.label}</div>
            </div>
          ))}
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-sm">
          <h3 className="text-sm font-bold mb-4">Popular Pages (Production Only — Localhost Excluded)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pages}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="page" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="views" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="flex gap-2">
          {(["daily", "weekly", "monthly"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize ${
                tab === t ? "bg-gradient-to-r from-[#0C2D9C] to-[#4F46E5] text-white" : "bg-white border border-[#E2E8F0]"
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

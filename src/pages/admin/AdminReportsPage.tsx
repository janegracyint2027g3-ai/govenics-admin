import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { FileSpreadsheet, Printer, RefreshCw } from "lucide-react";

export default function AdminReportsPage() {
  const { adminFetch } = useAdminAuth();
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("daily");
  const [analytics, setAnalytics] = useState<any>(null);
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [aRes, oRes] = await Promise.all([
      adminFetch("/api/admin/analytics"),
      adminFetch("/api/admin/overview?range=30d"),
    ]);
    if (aRes.ok && aRes.data) setAnalytics(aRes.data);
    if (oRes.ok && oRes.data) setOverview(oRes.data);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const rows = analytics?.reports?.[period] || [];
  const kpis = overview?.kpis || {};

  return (
    <AdminLayout title="Reports & Exports">
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#102D78] dark:text-white flex items-center gap-2">
              <FileSpreadsheet size={17} className="text-[#2457D6]" />
              <span>Executive Reporting Center</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Automated Daily, Weekly &amp; Monthly executive briefs generated from live Supabase &amp; Redis telemetry
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold hover:bg-slate-50"
            >
              <Printer size={13} /> Print / PDF
            </button>
            <button
              onClick={load}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#102D78] text-white text-xs font-semibold hover:bg-[#2457D6]"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh Reports
            </button>
          </div>
        </div>

        {/* Executive Snapshot Preview */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-[#2457D6]">30-Day Executive Snapshot</div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs">
            <div className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
              <div className="text-slate-500">Registered Users</div>
              <div className="text-xl font-bold text-[#102D78] mt-1 tabular-nums">{kpis.totalRegisteredUsers ?? 0}</div>
            </div>
            <div className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
              <div className="text-slate-500">Total Leads</div>
              <div className="text-xl font-bold text-[#102D78] mt-1 tabular-nums">{kpis.totalLeads ?? 0}</div>
            </div>
            <div className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
              <div className="text-slate-500">Consultations</div>
              <div className="text-xl font-bold text-[#102D78] mt-1 tabular-nums">{kpis.totalConsultations ?? 0}</div>
            </div>
            <div className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
              <div className="text-slate-500">Page Views</div>
              <div className="text-xl font-bold text-[#102D78] mt-1 tabular-nums">{kpis.websitePageViews ?? 0}</div>
            </div>
            <div className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
              <div className="text-slate-500">CTA Interactions</div>
              <div className="text-xl font-bold text-[#102D78] mt-1 tabular-nums">{kpis.ctaInteractions ?? 0}</div>
            </div>
          </div>
        </div>

        <div className="flex gap-2">
          {(["daily", "weekly", "monthly"] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold capitalize ${
                period === p ? "bg-[#102D78] text-white" : "bg-white border border-[#E2E8F0] text-slate-700"
              }`}
            >
              {p} Reports
            </button>
          ))}
        </div>

        <AdminDataTable
          title={`${period.toUpperCase()} Automated Reports`}
          rows={rows}
          loading={loading}
          exportFilename={`govenics-${period}-executive-report.csv`}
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

import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { Activity, CheckCircle2, AlertCircle, RefreshCw, Database, Server } from "lucide-react";

export default function AdminSystemHealthPage() {
  const { adminFetch } = useAdminAuth();
  const [integrations, setIntegrations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkedAt, setCheckedAt] = useState<string>("");

  const load = async () => {
    setLoading(true);
    const r = await adminFetch("/api/admin/integrations");
    if (r.ok && r.data) {
      setIntegrations(r.data.integrations || []);
      setCheckedAt(new Date().toLocaleTimeString());
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const connectedCount = integrations.filter((i) => i.status === "Connected").length;
  const degradedCount = integrations.filter((i) => i.health === "Degraded" || i.status === "Disconnected").length;

  return (
    <AdminLayout title="System Health">
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#102D78] dark:text-white flex items-center gap-2">
              <Activity size={17} className="text-[#2457D6]" />
              <span>Infrastructure &amp; Integration Health Monitor</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live probe results for Supabase, Upstash Redis, Google Sheets Sync Queue, WordPress CMS, and notification providers
              {checkedAt ? ` · Last checked at ${checkedAt}` : ""}
            </p>
          </div>
          <button
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#102D78] hover:bg-[#2457D6] text-white text-xs font-semibold transition-colors"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Run Health Check
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><Server size={13} /> Monitored Services</div>
            <div className="text-2xl font-bold text-[#102D78] mt-1 tabular-nums">{integrations.length}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><Database size={13} /> Connected</div>
            <div className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">{connectedCount}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><AlertCircle size={13} /> Degraded / Disconnected</div>
            <div className="text-2xl font-bold text-rose-700 mt-1 tabular-nums">{degradedCount}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {loading ? (
            <div className="text-xs text-slate-400">Probing platform services...</div>
          ) : (
            integrations.map((i) => {
              const ok = i.status === "Connected";
              return (
                <div key={i.name} className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#102D78] dark:text-white">{i.name}</h3>
                    {ok ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EAF1FF] text-[#102D78] text-[11px] font-semibold">
                        <CheckCircle2 size={12} /> Connected
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[11px] font-semibold">
                        <AlertCircle size={12} /> {i.status}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500">
                    Health: <strong className={i.health === "Degraded" ? "text-rose-600" : "text-slate-800 dark:text-slate-200"}>{i.health}</strong>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">{i.details}</div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </AdminLayout>
  );
}

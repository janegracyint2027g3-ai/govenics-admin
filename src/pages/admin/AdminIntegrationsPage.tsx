import { useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { RefreshCw, CheckCircle2, AlertCircle, Plug, ShieldCheck } from "lucide-react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";

const COLORS = ["#102D78", "#2457D6", "#F59E0B", "#EF4444"];

export default function AdminIntegrationsPage() {
  const { adminFetch } = useAdminAuth();
  const [integrations, setIntegrations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const r = await adminFetch("/api/admin/integrations");
    if (r.ok && r.data) setIntegrations(r.data.integrations || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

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
            <strong className="text-[#102D78]">Platform Connectors</strong> · Live status &amp; queue health checks
          </div>
          <button onClick={load} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#102D78] hover:bg-[#2457D6] text-white text-xs font-semibold">
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Test Connections
          </button>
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
      </div>
    </AdminLayout>
  );
}

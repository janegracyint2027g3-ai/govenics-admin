import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { RefreshCw, CheckCircle2, AlertCircle } from "lucide-react";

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

  return (
    <AdminLayout title="Integrations">
      <div className="space-y-4">
        <div className="flex justify-end">
          <button onClick={load} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#0C2D9C] to-[#4F46E5] text-white text-xs font-semibold">
            <RefreshCw size={13} /> Test Connections
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {loading ? (
            <div className="text-xs text-slate-400">Checking integrations...</div>
          ) : (
            integrations.map((i) => (
              <div key={i.name} className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold">{i.name}</h3>
                  {i.status === "Connected" ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-[#0C2D9C] text-[11px] font-semibold">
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

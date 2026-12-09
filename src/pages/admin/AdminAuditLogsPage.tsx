import { useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { ClipboardList, Users, Layers, CheckCircle2 } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

export default function AdminAuditLogsPage() {
  const { adminFetch } = useAdminAuth();
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const r = await adminFetch("/api/admin/audit-logs");
      if (r.ok && r.data) setLogs(r.data.logs || []);
      setLoading(false);
    })();
  }, []);

  const uniqueAdmins = useMemo(() => new Set(logs.map((l) => l.admin_email).filter(Boolean)).size, [logs]);
  const uniqueModules = useMemo(() => new Set(logs.map((l) => l.module).filter(Boolean)).size, [logs]);
  const successCount = useMemo(() => logs.filter((l) => /success|ok/i.test(String(l.result || "success"))).length, [logs]);

  const moduleChart = useMemo(() => {
    const map = new Map<string, number>();
    logs.forEach((l) => {
      const m = l.module || "core";
      map.set(m, (map.get(m) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [logs]);

  const actionChart = useMemo(() => {
    const map = new Map<string, number>();
    logs.forEach((l) => {
      const a = l.action || "EVENT";
      map.set(a, (map.get(a) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, value]) => ({ name, value }));
  }, [logs]);

  return (
    <AdminLayout title="Activity & Audit Logs">
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><ClipboardList size={13} className="text-[#2457D6]" /> Total Audit Events</div>
            <div className="text-2xl font-bold text-[#102D78] mt-1 tabular-nums">{logs.length}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><Users size={13} className="text-[#2457D6]" /> Active Admins</div>
            <div className="text-2xl font-bold text-[#102D78] mt-1 tabular-nums">{uniqueAdmins}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><Layers size={13} className="text-[#2457D6]" /> Modules Audited</div>
            <div className="text-2xl font-bold text-[#102D78] mt-1 tabular-nums">{uniqueModules}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><CheckCircle2 size={13} className="text-[#2457D6]" /> Successful Events</div>
            <div className="text-2xl font-bold text-[#102D78] mt-1 tabular-nums">{successCount}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-bold text-[#102D78] mb-3">Audit Events by Module</h3>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={moduleChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#2457D6" radius={[5, 5, 0, 0]} name="Events" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-bold text-[#102D78] mb-3">Top Administrative Actions</h3>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={actionChart} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="name" type="category" width={140} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#102D78" radius={[0, 5, 5, 0]} name="Count" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <AdminDataTable
          title="Immutable Administrator Audit Trail"
          rows={logs}
          loading={loading}
          exportFilename="govenics-admin-audit-logs.csv"
          columns={[
            { key: "activity_id", label: "Activity ID" },
            { key: "admin_email", label: "Admin User" },
            { key: "action", label: "Action" },
            { key: "module", label: "Module" },
            { key: "record_id", label: "Record ID" },
            { key: "ip_address", label: "IP Address" },
            { key: "result", label: "Result" },
            { key: "description", label: "Description" },
            { key: "created_at", label: "Timestamp", render: (r) => new Date(r.created_at).toLocaleString() },
          ]}
        />
      </div>
    </AdminLayout>
  );
}

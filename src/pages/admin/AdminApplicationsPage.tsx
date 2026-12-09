import { useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { FileText, Briefcase, Handshake, CheckCircle2 } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

const COLORS = ["#102D78", "#2457D6", "#3B82F6", "#60A5FA"];

export default function AdminApplicationsPage() {
  const { adminFetch, hasPermission } = useAdminAuth();
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const r = await adminFetch("/api/admin/applications");
    if (r.ok && r.data) setApps(r.data.applications || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const reviewApp = async (row: any, status: string) => {
    const remarks = window.prompt(`Remarks for ${status}:`, row.raw_payload?.remarks || "") ?? "";
    const r = await adminFetch("/api/admin/applications", {
      method: "PATCH",
      body: JSON.stringify({
        id: row.id,
        application_type: row.application_type,
        status,
        assigned_to: row.raw_payload?.assigned_to || "SUPER_ADMIN",
        remarks,
      }),
    });
    if (r.ok) {
      setMsg(`Application marked as ${status}.`);
      load();
    }
  };

  const stats = useMemo(() => {
    const career = apps.filter((a) => /career/i.test(String(a.application_type))).length;
    const partner = apps.filter((a) => /partner/i.test(String(a.application_type))).length;
    const approved = apps.filter((a) => a.status === "Approved").length;
    return [
      { label: "Total Applications", value: apps.length, icon: FileText },
      { label: "Career Applications", value: career, icon: Briefcase },
      { label: "Partner Applications", value: partner, icon: Handshake },
      { label: "Approved", value: approved, icon: CheckCircle2 },
    ];
  }, [apps]);

  const typeData = useMemo(() => {
    const map = new Map<string, number>();
    apps.forEach((a) => {
      const t = a.application_type || "Other";
      map.set(t, (map.get(t) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [apps]);

  const statusData = useMemo(() => {
    const map = new Map<string, number>();
    apps.forEach((a) => {
      const s = a.status || "Pending";
      map.set(s, (map.get(s) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [apps]);

  return (
    <AdminLayout title="Application Management">
      <div className="space-y-6">
        {msg && <div className="text-xs bg-[#EAF1FF] border border-blue-200 text-[#102D78] font-semibold px-4 py-2.5 rounded-xl">{msg}</div>}

        {/* Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.label} className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="p-2 rounded-lg bg-[#EAF1FF] text-[#102D78]"><Icon size={15} /></span>
                </div>
                <div className="text-2xl font-bold text-[#102D78] dark:text-blue-400 tabular-nums">{loading ? "—" : s.value}</div>
                <div className="text-xs text-slate-600 mt-0.5">{s.label}</div>
              </div>
            );
          })}
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-bold text-[#102D78] mb-3">Applications by Type</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={typeData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={42} outerRadius={75} label>
                    {typeData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-bold text-[#102D78] mb-3">Review Status Breakdown</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#2457D6" radius={[6, 6, 0, 0]} name="Applications" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <AdminDataTable
          title="Career & Partner Applications"
          rows={apps}
          loading={loading}
          exportFilename="govenics-applications.csv"
          columns={[
            { key: "application_type", label: "Type" },
            { key: "full_name", label: "Applicant" },
            { key: "email", label: "Email" },
            { key: "role", label: "Role / Partnership", render: (r) => r.role || r.partnership_type || "—" },
            {
              key: "status",
              label: "Status",
              render: (r) => <span className="px-2 py-0.5 rounded-full bg-[#EAF1FF] text-[#102D78] text-[11px] font-semibold">{r.status}</span>,
            },
            { key: "created_at", label: "Submitted", render: (r) => new Date(r.created_at).toLocaleDateString() },
            {
              key: "actions",
              label: "Review",
              render: (r) =>
                hasPermission("applications:manage") ? (
                  <div className="flex gap-1.5">
                    <button onClick={() => reviewApp(r, "Approved")} className="px-2 py-1 rounded bg-emerald-50 text-emerald-700 text-[11px] font-semibold">Approve</button>
                    <button onClick={() => reviewApp(r, "Rejected")} className="px-2 py-1 rounded bg-rose-50 text-rose-700 text-[11px] font-semibold">Reject</button>
                  </div>
                ) : "View only",
            },
          ]}
        />
      </div>
    </AdminLayout>
  );
}

import { useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { CalendarCheck, Clock, CheckCircle2, Sparkles } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

const COLORS = ["#102D78", "#2457D6", "#3B82F6", "#60A5FA"];

export default function AdminConsultationsPage() {
  const { adminFetch, hasPermission } = useAdminAuth();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const r = await adminFetch("/api/admin/consultations");
    if (r.ok && r.data) setItems(r.data.consultations || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const updateStatus = async (row: any, status: string) => {
    const r = await adminFetch("/api/admin/consultations", {
      method: "PATCH",
      body: JSON.stringify({ id: row.id, enquiry_type: row.enquiry_type, status }),
    });
    if (r.ok) {
      setMsg(`Enquiry status updated to ${status}.`);
      load();
    }
  };

  const stats = useMemo(() => {
    const strategy = items.filter((i) => /strategy/i.test(String(i.enquiry_type))).length;
    const scheduled = items.filter((i) => ["Confirmed", "Scheduled"].includes(i.status)).length;
    const completed = items.filter((i) => i.status === "Completed").length;
    return [
      { label: "Total Enquiries", value: items.length, icon: CalendarCheck },
      { label: "Strategy Sessions", value: strategy, icon: Sparkles },
      { label: "Scheduled / Confirmed", value: scheduled, icon: Clock },
      { label: "Completed", value: completed, icon: CheckCircle2 },
    ];
  }, [items]);

  const typeChart = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((i) => {
      const t = i.enquiry_type || "General";
      map.set(t, (map.get(t) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [items]);

  const statusChart = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((i) => {
      const s = i.status || "New";
      map.set(s, (map.get(s) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [items]);

  return (
    <AdminLayout title="Enquiries & Consultations">
      <div className="space-y-6">
        {msg && <div className="text-xs bg-[#EAF1FF] border border-blue-200 text-[#102D78] font-semibold px-4 py-2.5 rounded-xl">{msg}</div>}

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

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-bold text-[#102D78] mb-3">Enquiry Type Distribution</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={typeChart} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={42} outerRadius={75} label>
                    {typeChart.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-bold text-[#102D78] mb-3">Consultation Status Pipeline</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#2457D6" radius={[6, 6, 0, 0]} name="Requests" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <AdminDataTable
          title="Consultations, Strategy Sessions & Enquiries"
          rows={items}
          loading={loading}
          exportFilename="govenics-consultations.csv"
          columns={[
            { key: "enquiry_type", label: "Type" },
            { key: "full_name", label: "Name" },
            { key: "email", label: "Email" },
            { key: "company", label: "Company" },
            { key: "preferred_date", label: "Preferred Date", render: (r) => r.preferred_date || r.timeline || "—" },
            {
              key: "status",
              label: "Status",
              render: (r) =>
                hasPermission("consultations:manage") ? (
                  <select
                    value={r.status || "New"}
                    onChange={(e) => updateStatus(r, e.target.value)}
                    className="text-xs border border-[#E2E8F0] rounded-lg px-2 py-1 bg-white"
                  >
                    {["New", "Confirmed", "Scheduled", "Completed", "Cancelled"].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                ) : (
                  r.status
                ),
            },
            { key: "created_at", label: "Created", render: (r) => new Date(r.created_at).toLocaleDateString() },
          ]}
        />
      </div>
    </AdminLayout>
  );
}

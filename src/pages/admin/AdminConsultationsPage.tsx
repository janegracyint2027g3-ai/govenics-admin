import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";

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

  return (
    <AdminLayout title="Enquiries & Consultations">
      <div className="space-y-4">
        {msg && <div className="text-xs bg-blue-50 border border-blue-200 text-[#0C2D9C] px-4 py-2.5 rounded-xl">{msg}</div>}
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

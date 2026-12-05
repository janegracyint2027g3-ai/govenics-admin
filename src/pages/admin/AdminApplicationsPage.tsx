import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";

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

  return (
    <AdminLayout title="Application Management">
      <div className="space-y-4">
        {msg && <div className="text-xs bg-blue-50 border border-blue-200 text-[#0C2D9C] px-4 py-2.5 rounded-xl">{msg}</div>}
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
              render: (r) => <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#0C2D9C] text-[11px] font-semibold">{r.status}</span>,
            },
            { key: "created_at", label: "Submitted", render: (r) => new Date(r.created_at).toLocaleDateString() },
            {
              key: "actions",
              label: "Review",
              render: (r) =>
                hasPermission("applications:manage") ? (
                  <div className="flex gap-1.5">
                    <button onClick={() => reviewApp(r, "Approved")} className="px-2 py-1 rounded bg-emerald-50 text-emerald-700 text-[11px]">Approve</button>
                    <button onClick={() => reviewApp(r, "Rejected")} className="px-2 py-1 rounded bg-rose-50 text-rose-700 text-[11px]">Reject</button>
                  </div>
                ) : "View only",
            },
          ]}
        />
      </div>
    </AdminLayout>
  );
}

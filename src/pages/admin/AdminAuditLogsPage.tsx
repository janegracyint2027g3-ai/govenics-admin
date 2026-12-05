import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";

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

  return (
    <AdminLayout title="Activity & Audit Logs">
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
    </AdminLayout>
  );
}

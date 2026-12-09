import { useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { ShieldAlert, KeyRound, UserX, ClipboardList, RefreshCw } from "lucide-react";

export default function AdminSecurityPage() {
  const { adminFetch } = useAdminAuth();
  const [logs, setLogs] = useState<any[]>([]);
  const [logins, setLogins] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [aRes, uRes] = await Promise.all([
      adminFetch("/api/admin/audit-logs"),
      adminFetch("/api/admin/users"),
    ]);
    if (aRes.ok && aRes.data) setLogs(aRes.data.logs || []);
    if (uRes.ok && uRes.data) {
      setLogins(uRes.data.loginHistory || []);
      setUsers(uRes.data.users || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const failedLogins = useMemo(
    () => logins.filter((l) => /fail|invalid|denied|block/i.test(String(l.login_status || ""))).length,
    [logins]
  );
  const suspendedCount = useMemo(
    () => users.filter((u) => u.registration_status === "Suspended").length,
    [users]
  );

  return (
    <AdminLayout title="Security Monitoring">
      <div className="space-y-6">
        <div className="flex items-center justify-between bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <ShieldAlert size={16} className="text-[#2457D6]" />
            <span className="font-bold text-[#102D78]">Governance &amp; Security Telemetry</span>
            <span>· Live Authentication, Access Control &amp; Audit Events</span>
          </div>
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold hover:bg-slate-50"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><ClipboardList size={13} /> Audit Events</div>
            <div className="text-2xl font-bold text-[#102D78] mt-1 tabular-nums">{logs.length}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><KeyRound size={13} /> Recorded Logins</div>
            <div className="text-2xl font-bold text-[#102D78] mt-1 tabular-nums">{logins.length}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><ShieldAlert size={13} /> Failed Attempts</div>
            <div className="text-2xl font-bold text-rose-700 mt-1 tabular-nums">{failedLogins}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><UserX size={13} /> Suspended Accounts</div>
            <div className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">{suspendedCount}</div>
          </div>
        </div>

        <AdminDataTable
          title="Login Monitoring & Session Events"
          rows={logins}
          loading={loading}
          exportFilename="govenics-security-logins.csv"
          columns={[
            { key: "user_id", label: "User ID" },
            { key: "email", label: "Email" },
            { key: "login_status", label: "Status" },
            { key: "ip_address", label: "IP Address" },
            { key: "ip_location", label: "Location" },
            { key: "login_timestamp", label: "Timestamp", render: (r) => new Date(r.login_timestamp || r.created_at).toLocaleString() },
          ]}
        />

        <AdminDataTable
          title="Administrative Security & Audit Trail"
          rows={logs}
          loading={loading}
          exportFilename="govenics-security-audit.csv"
          columns={[
            { key: "activity_id", label: "Event ID" },
            { key: "admin_email", label: "Administrator" },
            { key: "action", label: "Action" },
            { key: "module", label: "Module" },
            { key: "result", label: "Result" },
            { key: "description", label: "Description" },
            { key: "created_at", label: "Timestamp", render: (r) => new Date(r.created_at).toLocaleString() },
          ]}
        />
      </div>
    </AdminLayout>
  );
}

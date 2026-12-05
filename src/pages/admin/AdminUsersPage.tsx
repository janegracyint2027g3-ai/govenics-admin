import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";

export default function AdminUsersPage() {
  const { adminFetch, hasPermission } = useAdminAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [loginHistory, setLoginHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState("all");
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const r = await adminFetch("/api/admin/users");
    if (r.ok && r.data) {
      setUsers(r.data.users || []);
      setLoginHistory(r.data.loginHistory || []);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const updateUserStatus = async (id: string, registration_status: string) => {
    const r = await adminFetch("/api/admin/users", {
      method: "PATCH",
      body: JSON.stringify({ id, registration_status }),
    });
    if (r.ok) {
      setMsg(`User status updated to ${registration_status}.`);
      load();
    }
  };

  const deleteUser = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this user record?")) return;
    const r = await adminFetch(`/api/admin/users?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (r.ok) {
      setMsg("User record deleted.");
      load();
    }
  };

  const filtered = users.filter((u) => roleFilter === "all" || (u.registration_type || "Standard") === roleFilter);
  const roles = Array.from(new Set(users.map((u) => u.registration_type || "Standard")));

  return (
    <AdminLayout title="User Management">
      <div className="space-y-6">
        {msg && <div className="text-xs bg-blue-50 border border-blue-200 text-[#0C2D9C] px-4 py-2.5 rounded-xl">{msg}</div>}

        <div className="flex items-center gap-3">
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="text-xs border border-[#E2E8F0] rounded-xl px-3 py-2 bg-white">
            <option value="all">All Roles / Types</option>
            {roles.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>

        <AdminDataTable
          title="Registered Users"
          rows={filtered}
          loading={loading}
          exportFilename="govenics-users.csv"
          columns={[
            { key: "user_id", label: "User ID" },
            { key: "full_name", label: "Name" },
            { key: "business_email", label: "Email" },
            { key: "company_name", label: "Company" },
            { key: "registration_type", label: "Role", render: (r) => r.registration_type || "User" },
            {
              key: "registration_status",
              label: "Status",
              render: (r) => (
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  r.registration_status === "Suspended" ? "bg-rose-100 text-rose-700" : "bg-blue-50 text-[#0C2D9C]"
                }`}>
                  {r.registration_status || "Active"}
                </span>
              ),
            },
            { key: "created_at", label: "Registered", render: (r) => new Date(r.created_at).toLocaleDateString() },
            { key: "last_login", label: "Last Login", render: (r) => r.last_login ? new Date(r.last_login).toLocaleString() : "—" },
            {
              key: "actions",
              label: "Actions",
              render: (r) =>
                hasPermission("users:manage") ? (
                  <div className="flex gap-1.5">
                    <button onClick={() => updateUserStatus(r.id, "Verified")} className="px-2 py-1 text-[11px] rounded bg-blue-50 text-[#0C2D9C] hover:bg-blue-100">Verify</button>
                    {r.registration_status === "Suspended" ? (
                      <button onClick={() => updateUserStatus(r.id, "Active")} className="px-2 py-1 text-[11px] rounded bg-emerald-50 text-emerald-700">Activate</button>
                    ) : (
                      <button onClick={() => updateUserStatus(r.id, "Suspended")} className="px-2 py-1 text-[11px] rounded bg-amber-50 text-amber-700">Suspend</button>
                    )}
                    <button onClick={() => deleteUser(r.id)} className="px-2 py-1 text-[11px] rounded bg-rose-50 text-rose-700">Delete</button>
                  </div>
                ) : "Read-only",
            },
          ]}
        />

        <AdminDataTable
          title="Recent Login History"
          rows={loginHistory}
          loading={loading}
          exportFilename="govenics-login-history.csv"
          columns={[
            { key: "email", label: "Email" },
            { key: "login_status", label: "Status" },
            { key: "ip_address", label: "IP Address" },
            { key: "created_at", label: "Timestamp", render: (r) => new Date(r.created_at).toLocaleString() },
          ]}
        />
      </div>
    </AdminLayout>
  );
}

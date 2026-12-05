import React, { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";

export default function AdminRolesPage() {
  const { adminFetch, admin } = useAdminAuth();
  const [roles, setRoles] = useState<any[]>([]);
  const [admins, setAdmins] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [roleCode, setRoleCode] = useState("ADMIN");
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const r = await adminFetch("/api/admin/roles");
    if (r.ok && r.data) {
      setRoles(r.data.roles || []);
      setAdmins(r.data.admins || []);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const createAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await adminFetch("/api/admin/roles", {
      method: "POST",
      body: JSON.stringify({ email, fullName, password, roleCode }),
    });
    if (r.ok) {
      setMsg(`Created admin ${email} (${roleCode}).`);
      setEmail(""); setFullName(""); setPassword("");
      load();
    } else {
      setMsg(r.error || "Failed to create admin.");
    }
  };

  return (
    <AdminLayout title="Roles & Permissions">
      <div className="space-y-6">
        {msg && <div className="text-xs bg-blue-50 border border-blue-200 text-[#0C2D9C] px-4 py-2.5 rounded-xl">{msg}</div>}

        {admin?.roleCode === "SUPER_ADMIN" && (
          <form onSubmit={createAdmin} className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-semibold mb-1">Full Name</label>
              <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full text-xs border rounded-lg px-2.5 py-2" placeholder="Name" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Email</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full text-xs border rounded-lg px-2.5 py-2" placeholder="admin@govenics.com" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Initial Password</label>
              <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full text-xs border rounded-lg px-2.5 py-2" placeholder="Min 8 chars" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Role</label>
              <select value={roleCode} onChange={(e) => setRoleCode(e.target.value)} className="w-full text-xs border rounded-lg px-2.5 py-2 bg-white">
                {roles.map((r) => <option key={r.role_code} value={r.role_code}>{r.role_code}</option>)}
              </select>
            </div>
            <button type="submit" className="py-2 px-4 rounded-xl bg-gradient-to-r from-[#0C2D9C] to-[#4F46E5] text-white text-xs font-semibold">
              Create Admin
            </button>
          </form>
        )}

        <AdminDataTable
          title="RBAC Roles"
          rows={roles}
          loading={loading}
          exportFilename="govenics-rbac-roles.csv"
          columns={[
            { key: "role_code", label: "Role Code" },
            { key: "role_name", label: "Role Name" },
            { key: "description", label: "Description" },
          ]}
        />

        <AdminDataTable
          title="Administrator Accounts"
          rows={admins}
          loading={loading}
          exportFilename="govenics-admin-accounts.csv"
          columns={[
            { key: "full_name", label: "Name" },
            { key: "email", label: "Email" },
            { key: "role_code", label: "Role" },
            { key: "status", label: "Status" },
            { key: "last_login_at", label: "Last Login", render: (r) => r.last_login_at ? new Date(r.last_login_at).toLocaleString() : "—" },
          ]}
        />
      </div>
    </AdminLayout>
  );
}

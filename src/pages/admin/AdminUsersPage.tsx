import { useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { Users, ShieldCheck, Clock, UserCheck, UserX, UserPlus, X, Building2 } from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";

const BLUE_PALETTE = ["#0C1B3A", "#102D78", "#2457D6", "#3B82F6", "#0EA5E9", "#93C5FD"];
const BLUE_TOOLTIP_PROPS = {
  contentStyle: { backgroundColor: "#0C1B3A", borderColor: "#1E3A8A", borderRadius: "10px", color: "#FFFFFF", fontSize: "12px" },
  labelStyle: { color: "#FFFFFF", fontWeight: 700 },
  itemStyle: { color: "#BAE6FD", fontWeight: 600 },
};

export default function AdminUsersPage() {
  const { adminFetch, hasPermission } = useAdminAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [loginHistory, setLoginHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [drawerUser, setDrawerUser] = useState<any | null>(null);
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

  const bulkUpdateStatus = async (status: string) => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Update ${selectedIds.length} selected user(s) to ${status}?`)) return;
    await Promise.all(
      selectedIds.map((id) =>
        adminFetch("/api/admin/users", { method: "PATCH", body: JSON.stringify({ id, registration_status: status }) })
      )
    );
    setSelectedIds([]);
    setMsg(`Updated ${selectedIds.length} user(s) to ${status}.`);
    load();
  };

  const deleteUser = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this user record?")) return;
    const r = await adminFetch(`/api/admin/users?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (r.ok) {
      setMsg("User record deleted.");
      if (drawerUser?.id === id) setDrawerUser(null);
      load();
    }
  };

  const roles = useMemo(() => Array.from(new Set(users.map((u) => u.registration_type || "Standard"))), [users]);

  const filtered = useMemo(() => {
    return users.filter((u) => {
      const roleOk = roleFilter === "all" || (u.registration_type || "Standard") === roleFilter;
      const st = u.registration_status || "Active";
      const statusOk = statusFilter === "all" || st === statusFilter;
      return roleOk && statusOk;
    });
  }, [users, roleFilter, statusFilter]);

  const kpis = useMemo(() => {
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return [
      { label: "Total Users", value: users.length, icon: Users },
      { label: "Verified Users", value: users.filter((u) => ["Active", "Verified"].includes(u.registration_status)).length, icon: ShieldCheck },
      { label: "Pending Verification", value: users.filter((u) => u.registration_status === "Pending").length, icon: Clock },
      { label: "Active Users", value: users.filter((u) => u.registration_status !== "Suspended").length, icon: UserCheck },
      { label: "Suspended Users", value: users.filter((u) => u.registration_status === "Suspended").length, icon: UserX },
      { label: "New (30 Days)", value: users.filter((u) => new Date(u.created_at).getTime() >= thirtyDaysAgo).length, icon: UserPlus },
    ];
  }, [users]);

  const drawerLogins = useMemo(() => {
    if (!drawerUser) return [];
    const email = String(drawerUser.business_email || "").toLowerCase();
    return loginHistory.filter(
      (l) => String(l.email || "").toLowerCase() === email || l.user_id === drawerUser.user_id
    );
  }, [drawerUser, loginHistory]);

  const statusChartData = useMemo(() => {
    const map = new Map<string, number>();
    users.forEach((u) => {
      const st = u.registration_status || "Active";
      map.set(st, (map.get(st) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [users]);

  const monthlyRegData = useMemo(() => {
    const map = new Map<string, number>();
    users.forEach((u) => {
      const ym = String(u.created_at || "").slice(0, 7);
      if (ym) map.set(ym, (map.get(ym) || 0) + 1);
    });
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-12)
      .map(([month, registrations]) => ({ month, registrations }));
  }, [users]);

  return (
    <AdminLayout title="User Management">
      <div className="space-y-6">
        {msg && <div className="text-xs bg-[#EAF1FF] border border-blue-200 text-[#102D78] font-semibold px-4 py-2.5 rounded-xl">{msg}</div>}

        {/* 6 KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {kpis.map((k) => {
            const Icon = k.icon;
            return (
              <div key={k.label} className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="p-2 rounded-lg bg-[#EAF1FF] text-[#102D78]"><Icon size={14} /></span>
                </div>
                <div className="text-2xl font-bold text-[#102D78] dark:text-blue-400 tabular-nums">{loading ? "—" : k.value}</div>
                <div className="text-xs text-slate-600 mt-0.5">{k.label}</div>
              </div>
            );
          })}
        </div>

        {/* Blue-Family Interactive User Intelligence Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-extrabold text-[#102D78] mb-1">Account Status Distribution</h3>
            <p className="text-[11px] text-slate-500 mb-3">Click a slice to filter the user table below</p>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={40}
                    outerRadius={72}
                    paddingAngle={3}
                    label
                    onClick={(entry: any) => {
                      if (entry?.name) {
                        setStatusFilter(statusFilter === entry.name ? "all" : entry.name);
                      }
                    }}
                  >
                    {statusChartData.map((entry, idx) => (
                      <Cell
                        key={entry.name}
                        fill={BLUE_PALETTE[idx % BLUE_PALETTE.length]}
                        opacity={statusFilter !== "all" && statusFilter !== entry.name ? 0.35 : 1}
                        className="cursor-pointer"
                      />
                    ))}
                  </Pie>
                  <Tooltip {...BLUE_TOOLTIP_PROPS} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-extrabold text-[#102D78] mb-1">Monthly User Registration Growth</h3>
            <p className="text-[11px] text-slate-500 mb-3">Live onboarding velocity across recent months</p>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyRegData}>
                  <defs>
                    <linearGradient id="userGrowthBlue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2457D6" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#2457D6" stopOpacity={0.03} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip {...BLUE_TOOLTIP_PROPS} />
                  <Area type="monotone" dataKey="registrations" stroke="#102D78" strokeWidth={2.5} fill="url(#userGrowthBlue)" name="New Users" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Multi-Column Filters & Bulk Actions */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="text-xs border border-[#E2E8F0] rounded-lg px-3 py-2 bg-white">
              <option value="all">All Roles / Types</option>
              {roles.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="text-xs border border-[#E2E8F0] rounded-lg px-3 py-2 bg-white">
              <option value="all">All Account Statuses</option>
              {["Active", "Verified", "Pending", "Suspended"].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          {hasPermission("users:manage") && selectedIds.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">{selectedIds.length} selected</span>
              <button onClick={() => bulkUpdateStatus("Verified")} className="px-3 py-1.5 rounded-lg bg-[#2457D6] text-white text-xs font-semibold">
                Bulk Verify
              </button>
              <button onClick={() => bulkUpdateStatus("Suspended")} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold">
                Bulk Suspend
              </button>
            </div>
          )}
        </div>

        <AdminDataTable
          title="Registered Users"
          rows={filtered}
          loading={loading}
          exportFilename="govenics-users.csv"
          columns={[
            {
              key: "select",
              label: "Sel",
              render: (r) => (
                <input
                  type="checkbox"
                  checked={selectedIds.includes(r.id)}
                  onChange={(e) =>
                    setSelectedIds((prev) =>
                      e.target.checked ? [...prev, r.id] : prev.filter((id) => id !== r.id)
                    )
                  }
                />
              ),
            },
            {
              key: "full_name",
              label: "User",
              render: (r) => (
                <button
                  type="button"
                  onClick={() => setDrawerUser(r)}
                  className="flex items-center gap-2.5 text-left group"
                >
                  <span className="w-7 h-7 rounded-lg bg-[#102D78] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                    {(r.full_name || "U").slice(0, 2).toUpperCase()}
                  </span>
                  <div>
                    <div className="font-semibold text-[#102D78] group-hover:underline">{r.full_name || "—"}</div>
                    <div className="text-[11px] text-slate-400">{r.user_id}</div>
                  </div>
                </button>
              ),
            },
            { key: "business_email", label: "Email" },
            { key: "company_name", label: "Organization" },
            { key: "registration_type", label: "Role / Type", render: (r) => r.registration_type || "User" },
            {
              key: "registration_status",
              label: "Status",
              render: (r) => (
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  r.registration_status === "Suspended" ? "bg-rose-100 text-rose-700" : "bg-[#EAF1FF] text-[#102D78]"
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
              render: (r) => (
                <div className="flex gap-1.5">
                  <button onClick={() => setDrawerUser(r)} className="px-2 py-1 text-[11px] rounded border border-[#E2E8F0] text-slate-700 hover:bg-slate-50">
                    Details
                  </button>
                  {hasPermission("users:manage") && (
                    <>
                      <button onClick={() => updateUserStatus(r.id, "Verified")} className="px-2 py-1 text-[11px] rounded bg-[#EAF1FF] text-[#102D78] font-semibold">
                        Verify
                      </button>
                      <button onClick={() => updateUserStatus(r.id, r.registration_status === "Suspended" ? "Active" : "Suspended")} className="px-2 py-1 text-[11px] rounded bg-amber-50 text-amber-800">
                        {r.registration_status === "Suspended" ? "Activate" : "Suspend"}
                      </button>
                      <button onClick={() => deleteUser(r.id)} className="px-2 py-1 text-[11px] rounded bg-rose-50 text-rose-700">
                        Delete
                      </button>
                    </>
                  )}
                </div>
              ),
            },
          ]}
        />

        <AdminDataTable
          title="Recent Login Activity"
          rows={loginHistory}
          loading={loading}
          exportFilename="govenics-login-history.csv"
          columns={[
            { key: "user_id", label: "User ID" },
            { key: "email", label: "Email" },
            { key: "login_status", label: "Status" },
            { key: "ip_address", label: "IP Address" },
            { key: "ip_location", label: "Location" },
            { key: "login_timestamp", label: "Timestamp", render: (r) => new Date(r.login_timestamp || r.created_at).toLocaleString() },
          ]}
        />

        {/* User Detail Slide-Over Drawer */}
        {drawerUser && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end">
            <div className="bg-white dark:bg-slate-900 w-full max-w-md h-full overflow-y-auto p-6 shadow-2xl space-y-5 border-l border-[#E2E8F0]">
              <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#2457D6]">User Dossier</div>
                  <h3 className="text-lg font-bold text-[#102D78] dark:text-white">{drawerUser.full_name}</h3>
                  <div className="text-xs text-slate-500">{drawerUser.business_email}</div>
                </div>
                <button onClick={() => setDrawerUser(null)} className="p-1 text-slate-400 hover:text-slate-700">
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-3.5 rounded-xl bg-[#F5F7FB] border border-[#E2E8F0] space-y-1.5">
                  <div className="font-bold text-[#102D78] flex items-center gap-1.5">
                    <Building2 size={14} /> Organization &amp; Profile
                  </div>
                  <div><span className="text-slate-500">Organization:</span> <strong>{drawerUser.company_name || "—"}</strong></div>
                  <div><span className="text-slate-500">Industry:</span> <strong>{drawerUser.industry_sector || "—"}</strong></div>
                  <div><span className="text-slate-500">Location:</span> <strong>{[drawerUser.city, drawerUser.state_region, drawerUser.country].filter(Boolean).join(", ") || "—"}</strong></div>
                  <div><span className="text-slate-500">Role / Type:</span> <strong>{drawerUser.registration_type || "Standard"}</strong></div>
                  <div><span className="text-slate-500">Status:</span> <strong>{drawerUser.registration_status || "Active"}</strong></div>
                </div>

                <div>
                  <div className="font-bold text-[#102D78] mb-2">Login History ({drawerLogins.length})</div>
                  <div className="space-y-1.5 max-h-60 overflow-y-auto">
                    {drawerLogins.length === 0 ? (
                      <div className="text-slate-400">No recorded login events for this user.</div>
                    ) : (
                      drawerLogins.map((l, idx) => (
                        <div key={idx} className="p-2.5 rounded-lg border border-[#E2E8F0] flex justify-between">
                          <div>
                            <div className="font-semibold">{l.login_status}</div>
                            <div className="text-[11px] text-slate-500">{l.ip_location || l.ip_address || "Direct"}</div>
                          </div>
                          <div className="text-[11px] text-slate-400">{new Date(l.login_timestamp || l.created_at).toLocaleString()}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

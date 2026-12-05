import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Users, FileText, Target, CalendarCheck, BarChart3,
  BookOpen, Library, Network, Bot, Shield, Plug, ClipboardList, Settings,
  ChevronLeft, ChevronRight, Bell, Search, Sun, Moon, LogOut, Lock, Menu,
} from "lucide-react";
import { useAdminAuth } from "@/context/AdminAuthContext";

const NAV_GROUPS = [
  {
    label: "Core",
    items: [
      { to: "/", label: "Overview", icon: LayoutDashboard, perm: "dashboard:view" },
      { to: "/users", label: "User Management", icon: Users, perm: "users:view" },
      { to: "/applications", label: "Applications", icon: FileText, perm: "applications:view" },
      { to: "/leads", label: "Lead Management", icon: Target, perm: "leads:view" },
      { to: "/consultations", label: "Enquiries & Consults", icon: CalendarCheck, perm: "consultations:view" },
      { to: "/analytics", label: "Website Analytics", icon: BarChart3, perm: "analytics:view" },
    ],
  },
  {
    label: "Intelligence & CMS",
    items: [
      { to: "/content", label: "Content Management", icon: BookOpen, perm: "content:view" },
      { to: "/knowledge-library", label: "Knowledge Library", icon: Library, perm: "knowledge:view" },
      { to: "/knowledge-graph", label: "Knowledge Graph", icon: Network, perm: "knowledge:view" },
      { to: "/agents", label: "Agents & Workflows", icon: Bot, perm: "agents:view" },
    ],
  },
  {
    label: "Governance",
    items: [
      { to: "/roles", label: "Roles & Permissions", icon: Shield, perm: "roles:view" },
      { to: "/integrations", label: "Integrations", icon: Plug, perm: "integrations:view" },
      { to: "/audit-logs", label: "Activity & Audit Logs", icon: ClipboardList, perm: "audit_logs:view" },
      { to: "/settings", label: "Platform Settings", icon: Settings, perm: "settings:view" },
    ],
  },
];

interface AdminLayoutProps {
  title: string;
  children: React.ReactNode;
  onGlobalSearch?: (q: string) => void;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ title, children, onGlobalSearch }) => {
  const { admin, logout, hasPermission, mustChangePassword, changePassword } = useAdminAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showNotifs, setShowNotifs] = useState(false);

  // First-login forced password change state
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  const handleForcedPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr(null);
    setPwBusy(true);
    const res = await changePassword(curPw, newPw);
    setPwBusy(false);
    if (!res.success) setPwErr(res.error || "Failed to update password");
  };

  return (
    <div className={`${darkMode ? "dark bg-slate-950 text-slate-100" : "bg-[#F8FAFC] text-[#111827]"} min-h-screen flex`}>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div onClick={() => setMobileOpen(false)} className="fixed inset-0 bg-slate-900/30 z-40 lg:hidden" />
      )}

      {/* Left Sidebar (GOVENICS White/Cool-Grey Branded) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen flex flex-col border-r transition-all duration-200 ${
          darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-[#E2E8F0]"
        } ${collapsed ? "w-20" : "w-64"} ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[#E2E8F0] dark:border-slate-800">
          <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
            <img src="/logo.png" alt="GOVENICS GRC" className="h-8 w-auto flex-shrink-0" />
            {!collapsed && (
              <div className="leading-tight">
                <div className="text-sm font-bold text-[#0C2D9C] dark:text-blue-400">GOVENICS</div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Super Admin</div>
              </div>
            )}
          </Link>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:flex p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Toggle sidebar"
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {group.label}
                </div>
              )}
              <div className="space-y-1">
                {group.items
                  .filter((item) => hasPermission(item.perm))
                  .map((item) => {
                    const Icon = item.icon;
                    const active = location.pathname === item.to;
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileOpen(false)}
                        className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                          active
                            ? "bg-gradient-to-r from-[#0C2D9C] via-[#2563EB] to-[#4F46E5] text-white shadow-sm"
                            : darkMode
                            ? "text-slate-300 hover:bg-slate-800"
                            : "text-[#111827] hover:bg-blue-50/70 hover:text-[#0C2D9C]"
                        }`}
                      >
                        <Icon size={16} className="flex-shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </Link>
                    );
                  })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-[#E2E8F0] dark:border-slate-800">
          {!collapsed && admin && (
            <div className="px-2 py-2 mb-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <div className="text-xs font-semibold truncate">{admin.fullName}</div>
              <div className="text-[11px] text-slate-500 truncate">{admin.email}</div>
            </div>
          )}
          <button
            onClick={async () => {
              await logout();
              const publicSite = import.meta.env.VITE_PUBLIC_SITE_URL || "https://govnics-murex.vercel.app";
              window.location.href = publicSite;
            }}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition"
          >
            <LogOut size={15} />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top White Header */}
        <header
          className={`sticky top-0 z-30 h-16 px-4 sm:px-6 border-b flex items-center justify-between gap-4 ${
            darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-[#E2E8F0]"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            <div>
              <div className="text-[11px] text-slate-400 font-medium">
                GOVENICS Admin / <span className="text-[#2563EB]">{title}</span>
              </div>
              <h1 className="text-base sm:text-lg font-bold truncate">{title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative hidden md:block">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  onGlobalSearch?.(e.target.value);
                }}
                placeholder="Search admin records..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2563EB] w-56"
              />
            </div>

            <div className="relative">
              <button
                onClick={() => setShowNotifs(!showNotifs)}
                className="p-2 rounded-lg border border-[#E2E8F0] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 relative"
                aria-label="Notifications"
              >
                <Bell size={15} />
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
              </button>
              {showNotifs && (
                <div className="absolute right-0 mt-2 w-72 bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 rounded-xl shadow-lg p-3 text-xs z-50">
                  <div className="font-semibold mb-2">Admin Notifications</div>
                  <div className="text-slate-500">All platform services and audit trails are active.</div>
                </div>
              )}
            </div>

            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-lg border border-[#E2E8F0] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            {admin && (
              <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-[#0C2D9C] border border-blue-200">
                {admin.roleCode}
              </span>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mandatory First-Login Password Change Modal */}
      {mustChangePassword && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleForcedPasswordChange}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center gap-2.5 text-[#0C2D9C]">
              <Lock size={20} />
              <h2 className="text-lg font-bold text-[#111827] dark:text-white">Password Change Required</h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              For security, you must change the initial administrator password before accessing the GOVENICS Super Admin Portal.
            </p>
            <input
              type="password"
              required
              placeholder="Current password"
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="New password (min 8 characters)"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
            />
            {pwErr && <div className="text-xs text-rose-600 bg-rose-50 px-3 py-2 rounded-lg">{pwErr}</div>}
            <button
              type="submit"
              disabled={pwBusy}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#0C2D9C] via-[#2563EB] to-[#4F46E5] text-white text-sm font-semibold shadow-sm hover:opacity-95 disabled:opacity-50"
            >
              {pwBusy ? "Updating Password..." : "Update Password & Continue"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

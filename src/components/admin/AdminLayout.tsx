import React, { useMemo, useState, useRef, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  FileText,
  Target,
  CalendarCheck,
  BarChart3,
  BookOpen,
  Library,
  Network,
  Bot,
  Shield,
  Plug,
  ClipboardList,
  Settings,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Bell,
  Search,
  Sun,
  Moon,
  LogOut,
  Lock,
  Menu,
  Activity,
  FileSpreadsheet,
  ShieldAlert,
  ExternalLink,
  Database,
  Mail,
  Globe,
  GitBranch,
} from "lucide-react";
import { useAdminAuth } from "@/context/AdminAuthContext";

const NAV_GROUPS = [
  {
    id: "core",
    label: "Core",
    items: [
      { to: "/", label: "Executive Overview", icon: LayoutDashboard, perm: "dashboard:view" },
      { to: "/users", label: "User Management", icon: Users, perm: "users:view" },
      { to: "/applications", label: "Applications", icon: FileText, perm: "applications:view" },
      { to: "/leads", label: "Lead Management", icon: Target, perm: "leads:view" },
      { to: "/consultations", label: "Enquiries & Consults", icon: CalendarCheck, perm: "consultations:view" },
      { to: "/analytics", label: "Website Analytics", icon: BarChart3, perm: "analytics:view" },
    ],
  },
  {
    id: "intelligence",
    label: "Intelligence & CMS",
    items: [
      { to: "https://cms.govenics.com/", label: "Content Management", icon: BookOpen, perm: "content:view", external: true },
      { to: "/knowledge-library", label: "Knowledge Library", icon: Library, perm: "knowledge:view" },
      { to: "/knowledge-graph", label: "Knowledge Graph", icon: Network, perm: "knowledge:view" },
      { to: "/agents", label: "Agents & Workflows", icon: Bot, perm: "agents:view" },
    ],
  },
  {
    id: "integrations",
    label: "Integrations",
    items: [
      { to: "/integrations", label: "Integrations Overview", icon: Plug, perm: "integrations:view" },
      { to: "/integrations/database", label: "Database Integration", icon: Database, perm: "integrations:view" },
      { to: "/integrations/communication", label: "Communication Integration", icon: Mail, perm: "integrations:view" },
      { to: "/integrations/cms", label: "CMS Integration", icon: Globe, perm: "integrations:view" },
      { to: "/integrations/workflow", label: "Workflow Integration (Jira)", icon: GitBranch, perm: "integrations:view" },
    ],
  },
  {
    id: "governance",
    label: "Governance & Security",
    items: [
      { to: "/roles", label: "Roles & Permissions", icon: Shield, perm: "roles:view" },
      { to: "/audit-logs", label: "Activity & Audit Logs", icon: ClipboardList, perm: "audit_logs:view" },
      { to: "/security", label: "Security Monitoring", icon: ShieldAlert, perm: "audit_logs:view" },
    ],
  },
  {
    id: "system",
    label: "System",
    items: [
      { to: "/system-health", label: "System Health", icon: Activity, perm: "integrations:view" },
      { to: "/automation-monitor", label: "Automation Monitor", icon: Bot, perm: "agents:view" },
      { to: "/reports", label: "Reports & Exports", icon: FileSpreadsheet, perm: "analytics:view" },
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
  const { admin, adminFetch, logout, hasPermission, mustChangePassword, changePassword } = useAdminAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [headerSummary, setHeaderSummary] = useState<{
    compliances: number;
    upcoming: number;
    missed: number;
    analytics: number;
    notificationsCount: number;
    notifications: any[];
  }>({
    compliances: 0,
    upcoming: 0,
    missed: 0,
    analytics: 0,
    notificationsCount: 0,
    notifications: [],
  });

  useEffect(() => {
    let active = true;
    adminFetch("/api/admin/header-summary")
      .then((r) => {
        if (active && r.ok && r.data) {
          setHeaderSummary({
            compliances: r.data.compliances ?? 0,
            upcoming: r.data.upcoming ?? 0,
            missed: r.data.missed ?? 0,
            analytics: r.data.analytics ?? 0,
            notificationsCount: r.data.notificationsCount ?? 0,
            notifications: Array.isArray(r.data.notifications) ? r.data.notifications : [],
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem("govenics_admin_dark") === "1";
    } catch {
      return false;
    }
  });

  const toggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("govenics_admin_dark", next ? "1" : "0");
      } catch { /* ignore */ }
      return next;
    });
  };
  const [searchQuery, setSearchQuery] = useState("");
  const [navFilter, setNavFilter] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);

  const activeGroupId = useMemo(() => {
    const found = NAV_GROUPS.find((g) => g.items.some((i) => i.to === location.pathname));
    return found?.id || "core";
  }, [location.pathname]);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => ({
    core: activeGroupId === "core",
    intelligence: activeGroupId === "intelligence",
    integrations: activeGroupId === "integrations",
    governance: activeGroupId === "governance",
    system: activeGroupId === "system",
  }));

  useEffect(() => {
    setOpenGroups((prev) => ({ ...prev, [activeGroupId]: true }));
  }, [activeGroupId]);

  const searchRef = useRef<HTMLDivElement>(null);

  // First-login forced password change state
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const permittedItems = useMemo(() => {
    return NAV_GROUPS.flatMap((g) =>
      g.items
        .filter((item) => hasPermission(item.perm))
        .map((item) => ({ ...item, group: g.label }))
    );
  }, [hasPermission]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return permittedItems.slice(0, 8);
    return permittedItems.filter(
      (i) => i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q)
    );
  }, [permittedItems, searchQuery]);

  const handleForcedPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr(null);
    setPwBusy(true);
    const res = await changePassword(curPw, newPw);
    setPwBusy(false);
    if (!res.success) setPwErr(res.error || "Failed to update password");
  };

  return (
    <div className={`${darkMode ? "dark bg-slate-950 text-slate-100" : "bg-[#F5F7FB] text-slate-900"} min-h-screen flex`}>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div onClick={() => setMobileOpen(false)} className="fixed inset-0 bg-slate-900/40 z-40 lg:hidden" />
      )}

      {/* Left Deep-Navy Executive Sidebar */}
      <aside
        className={`admin-sidebar fixed lg:sticky top-0 left-0 z-50 h-screen flex flex-col text-white transition-all duration-200 ${
          collapsed ? "w-20" : "w-64"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
          <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-8 h-8 rounded-lg bg-white p-1 flex items-center justify-center shrink-0">
              <img src="/logo.png" alt="GOVENICS GRC" className="h-full w-auto object-contain" />
            </div>
            {!collapsed && (
              <div className="leading-tight">
                <div className="text-sm font-extrabold tracking-tight text-white">GOVENICS</div>
                <div className="text-[10px] font-semibold uppercase tracking-widest text-blue-200">
                  Super Admin
                </div>
              </div>
            )}
          </Link>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:flex p-1.5 rounded-lg text-blue-200 hover:bg-white/10 hover:text-white transition-colors"
            aria-label="Toggle sidebar"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>

        {!collapsed && (
          <div className="px-3 pt-3">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-blue-200/70" />
              <input
                value={navFilter}
                onChange={(e) => setNavFilter(e.target.value)}
                placeholder="Filter menu..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white/10 border border-white/15 text-[11px] text-white placeholder:text-blue-200/60 focus:outline-none focus:border-blue-300"
              />
            </div>
          </div>
        )}

        <nav className="admin-sidebar-scroll flex-1 overflow-y-auto px-3 py-3 space-y-2">
          {NAV_GROUPS.map((group) => {
            const q = navFilter.trim().toLowerCase();
            const visibleItems = group.items
              .filter((item) => hasPermission(item.perm))
              .filter((item) => !q || item.label.toLowerCase().includes(q));
            if (visibleItems.length === 0) return null;
            const isOpen = q ? true : openGroups[group.id] ?? false;
            const hasActive = visibleItems.some((item) => location.pathname === item.to);

            return (
              <div
                key={group.id}
                className={`rounded-xl border transition-colors ${
                  !collapsed && hasActive
                    ? "bg-white/[0.06] border-white/15"
                    : "border-transparent"
                }`}
              >
                {!collapsed && (
                  <button
                    type="button"
                    onClick={() => setOpenGroups((p) => ({ ...p, [group.id]: !isOpen }))}
                    className="w-full px-3 py-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-blue-200/80 hover:text-white transition-colors"
                  >
                    <span>{group.label}</span>
                    <span className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded-full bg-white/10 text-[9px] text-blue-100 tabular-nums">
                        {visibleItems.length}
                      </span>
                      <ChevronDown
                        size={12}
                        className={`transition-transform ${isOpen ? "rotate-0" : "-rotate-90"}`}
                      />
                    </span>
                  </button>
                )}
                {(collapsed || isOpen) && (
                  <div className="px-1.5 pb-2 space-y-0.5">
                    {visibleItems.map((item) => {
                      const Icon = item.icon;
                      const isExternal = Boolean((item as { external?: boolean }).external);
                      const active = !isExternal && location.pathname === item.to;
                      if (isExternal) {
                        return (
                          <a
                            key={item.to}
                            href={item.to}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={collapsed ? item.label : undefined}
                            onClick={() => setMobileOpen(false)}
                            className="flex items-center gap-3 px-3 py-1.5 rounded-lg text-xs font-medium transition-all text-blue-100/85 hover:bg-white/10 hover:text-white"
                          >
                            <Icon size={15} className="flex-shrink-0" />
                            {!collapsed && <span className="truncate flex-1">{item.label}</span>}
                            {!collapsed && <ExternalLink size={11} className="opacity-70 shrink-0" />}
                          </a>
                        );
                      }
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          title={collapsed ? item.label : undefined}
                          onClick={() => setMobileOpen(false)}
                          className={`flex items-center gap-3 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                            active
                              ? "bg-[#2457D6] text-white font-semibold shadow-sm"
                              : "text-blue-100/85 hover:bg-white/10 hover:text-white"
                          }`}
                        >
                          <Icon size={15} className="flex-shrink-0" />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Fixed Admin Profile Footer */}
        <div className="p-3 border-t border-white/10 space-y-2">
          {!collapsed && admin && (
            <div className="px-3 py-2 rounded-lg bg-white/10 border border-white/10">
              <div className="text-xs font-bold text-white truncate">{admin.fullName}</div>
              <div className="text-[11px] text-blue-200 truncate">{admin.email}</div>
            </div>
          )}
          <button
            onClick={async () => {
              await logout();
              const publicSite = import.meta.env.VITE_PUBLIC_SITE_URL || "https://govnics-murex.vercel.app";
              window.location.href = publicSite;
            }}
            title={collapsed ? "Sign Out" : undefined}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-rose-200 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/20 transition"
          >
            <LogOut size={15} />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top Header */}
        <header className="admin-topbar sticky top-0 z-30 h-16 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500 font-medium flex items-center gap-1.5">
                <span>GOVENICS Admin</span>
                <span>/</span>
                <span className="text-[#2457D6] font-semibold">{title}</span>
              </div>
              <h1 className="text-base sm:text-lg font-bold text-[#102D78] dark:text-white truncate">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Global Admin Search & Module Jumper */}
            <div ref={searchRef} className="relative hidden md:block">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                  onGlobalSearch?.(e.target.value);
                }}
                placeholder="Search modules or records..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2457D6] w-60"
              />
              {searchOpen && (
                <div className="absolute right-0 mt-1.5 w-72 bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 rounded-xl shadow-lg p-1.5 z-50">
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Permitted Modules
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-0.5">
                    {searchMatches.map((m) => {
                      const Icon = m.icon;
                      return (
                        <button
                          key={m.to}
                          type="button"
                          onClick={() => {
                            if ((m as { external?: boolean }).external) {
                              window.open(m.to, "_blank", "noopener,noreferrer");
                            } else {
                              navigate(m.to);
                            }
                            setSearchOpen(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs hover:bg-[#EAF1FF] dark:hover:bg-slate-800 transition-colors"
                        >
                          <Icon size={14} className="text-[#2457D6] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">{m.label}</div>
                            <div className="text-[10px] text-slate-400">{m.group}</div>
                          </div>
                        </button>
                      );
                    })}
                    {searchMatches.length === 0 && (
                      <div className="py-4 text-center text-xs text-slate-400">No matching modules</div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="relative">
              <button
                onClick={() => setShowNotifs(!showNotifs)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 relative text-[11px] font-bold text-slate-700 dark:text-slate-200"
                aria-label="Notifications"
              >
                <Bell size={14} className="text-[#2457D6]" />
                <span className="hidden sm:inline">Notification</span>
                <span className="px-1.5 py-0.5 rounded-full bg-[#2457D6] text-white text-[10px] tabular-nums">
                  {headerSummary.notificationsCount}
                </span>
              </button>
              {showNotifs && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 rounded-xl shadow-lg p-3.5 text-xs z-50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#102D78] dark:text-blue-300">
                      Notifications ({headerSummary.notificationsCount})
                    </span>
                    <Link
                      to="/system-health"
                      onClick={() => setShowNotifs(false)}
                      className="text-[11px] text-[#2457D6] font-semibold hover:underline"
                    >
                      System Health →
                    </Link>
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-1.5">
                    {headerSummary.notifications.length === 0 ? (
                      <div className="text-slate-500 py-2">No notifications recorded in database.</div>
                    ) : (
                      headerSummary.notifications.map((n: any, idx: number) => (
                        <div key={n.id || idx} className="p-2 rounded-lg bg-[#F5F7FB] dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700">
                          <div className="font-semibold text-slate-800 dark:text-slate-100">
                            {n.title || n.action || "System Alert"}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {n.message || n.description || ""}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={toggleDarkMode}
              className="p-2 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            {admin && (
              <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#EAF1FF] text-[#102D78] border border-blue-200">
                {admin.roleCode}
              </span>
            )}
          </div>
        </header>

        <main className="admin-main flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mandatory First-Login Password Change Modal */}
      {mustChangePassword && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleForcedPasswordChange}
            className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center gap-2.5 text-[#102D78]">
              <Lock size={20} />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Password Change Required</h2>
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
              className="w-full py-2.5 rounded-lg bg-[#102D78] hover:bg-[#2457D6] text-white text-sm font-semibold shadow-sm disabled:opacity-50"
            >
              {pwBusy ? "Updating Password..." : "Update Password & Continue"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { Navigate } from "react-router-dom";

export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  roleCode: string;
  status: string;
  mustChangePassword: boolean;
  lastLoginAt?: string;
}

interface AdminAuthContextType {
  admin: AdminUser | null;
  permissions: string[];
  isAuthenticated: boolean;
  isLoading: boolean;
  mustChangePassword: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshAdmin: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ success: boolean; error?: string }>;
  hasPermission: (perm: string) => boolean;
  adminFetch: <T = any>(path: string, init?: RequestInit) => Promise<{ ok: boolean; data?: T; error?: string }>;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);
const ADMIN_TOKEN_KEY = "govenics_admin_jwt_v1";

export const AdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const adminFetch = useCallback(async <T = any>(path: string, init: RequestInit = {}) => {
    try {
      const token = sessionStorage.getItem(ADMIN_TOKEN_KEY);
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...(init.headers as Record<string, string> || {}),
      };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(path, { ...init, credentials: "include", headers });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        return { ok: false, error: json.error || `HTTP ${res.status}` };
      }
      return { ok: true, data: json as T };
    } catch (err: any) {
      return { ok: false, error: err?.message || "Network request failed" };
    }
  }, []);

  const refreshAdmin = useCallback(async () => {
    setIsLoading(true);
    try {
      const r = await adminFetch<{ admin: AdminUser; permissions: string[] }>("/api/admin/auth/me");
      if (r.ok && r.data?.admin) {
        setAdmin(r.data.admin);
        setPermissions(r.data.permissions || []);
      } else {
        setAdmin(null);
        setPermissions([]);
      }
    } catch {
      setAdmin(null);
      setPermissions([]);
    } finally {
      setIsLoading(false);
    }
  }, [adminFetch]);

  useEffect(() => {
    refreshAdmin();
  }, [refreshAdmin]);

  const login = async (email: string, password: string) => {
    const r = await adminFetch<{ token: string; admin: AdminUser; permissions: string[] }>("/api/admin/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    if (!r.ok || !r.data) return { success: false, error: r.error || "Login failed" };
    if (r.data.token) sessionStorage.setItem(ADMIN_TOKEN_KEY, r.data.token);
    setAdmin(r.data.admin);
    setPermissions(r.data.permissions || []);
    return { success: true };
  };

  const logout = async () => {
    await adminFetch("/api/admin/auth/logout", { method: "POST" }).catch(() => {});
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    setAdmin(null);
    setPermissions([]);
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    const r = await adminFetch("/api/admin/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (!r.ok) return { success: false, error: r.error };
    await refreshAdmin();
    return { success: true };
  };

  const hasPermission = (perm: string) =>
    admin?.roleCode === "SUPER_ADMIN" || permissions.includes(perm);

  return (
    <AdminAuthContext.Provider
      value={{
        admin,
        permissions,
        isAuthenticated: Boolean(admin),
        isLoading,
        mustChangePassword: Boolean(admin?.mustChangePassword),
        login,
        logout,
        refreshAdmin,
        changePassword,
        hasPermission,
        adminFetch,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
};

export const useAdminAuth = () => {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error("useAdminAuth must be used inside AdminAuthProvider");
  return ctx;
};

export const AdminProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAdminAuth();
  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-blue-200 border-t-[#0C2D9C] rounded-full animate-spin" />
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

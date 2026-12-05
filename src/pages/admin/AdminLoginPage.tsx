import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, Lock, Mail, ArrowRight, KeyRound } from "lucide-react";
import { useAdminAuth } from "@/context/AdminAuthContext";

export default function AdminLoginPage() {
  const { login, isAuthenticated } = useAdminAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<"login" | "forgot" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = "Super Admin Sign In | GOVENICS GRC";
    if (isAuthenticated) navigate("/", { replace: true });
  }, [isAuthenticated, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await login(email, password);
    setBusy(false);
    if (res.success) navigate("/", { replace: true });
    else setError(res.error || "Invalid credentials");
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    const r = await fetch("/api/admin/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    setInfo(j.message || "Reset instructions generated.");
    setMode("reset");
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const r = await fetch("/api/admin/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: resetToken, newPassword }),
    });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok || j.success === false) setError(j.error || "Reset failed");
    else {
      setInfo("Password reset successfully. Sign in with your new password.");
      setMode("login");
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F8FAFC] via-white to-blue-50/70 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-3xl border border-[#E2E8F0] shadow-xl p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <img src="/logo.png" alt="GOVENICS GRC" className="h-11 w-auto" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-[#0C2D9C] text-[11px] font-semibold">
            <ShieldCheck size={13} /> Enterprise Super Admin Portal
          </div>
          <h1 className="text-2xl font-bold text-[#111827]">
            {mode === "login" ? "Administrator Sign In" : mode === "forgot" ? "Forgot Password" : "Reset Password"}
          </h1>
          <p className="text-xs text-slate-500">
            Authorized GOVENICS GRC administrators only. All sessions are audited.
          </p>
        </div>

        {error && <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">{error}</div>}
        {info && <div className="text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-xl px-3.5 py-2.5">{info}</div>}

        {mode === "login" && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Admin Email</label>
              <div className="relative">
                <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@gmail.com"
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
              <div className="relative">
                <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#0C2D9C] via-[#2563EB] to-[#4F46E5] text-white text-sm font-semibold shadow-md hover:opacity-95 transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {busy ? "Verifying..." : "Sign In to Admin Portal"} <ArrowRight size={15} />
            </button>

            <div className="text-center">
              <button type="button" onClick={() => setMode("forgot")} className="text-xs font-medium text-[#2563EB] hover:underline">
                Forgot password?
              </button>
            </div>
          </form>
        )}

        {mode === "forgot" && (
          <form onSubmit={handleForgot} className="space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter admin email"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E8F0]"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#0C2D9C] via-[#2563EB] to-[#4F46E5] text-white text-sm font-semibold"
            >
              Send Reset Code
            </button>
            <button type="button" onClick={() => setMode("login")} className="w-full text-xs text-slate-500">
              Back to Sign In
            </button>
          </form>
        )}

        {mode === "reset" && (
          <form onSubmit={handleReset} className="space-y-4">
            <div className="relative">
              <KeyRound size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder="Paste reset code"
                className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-[#E2E8F0]"
              />
            </div>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E8F0]"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#0C2D9C] via-[#2563EB] to-[#4F46E5] text-white text-sm font-semibold"
            >
              Reset Password
            </button>
            <button type="button" onClick={() => setMode("login")} className="w-full text-xs text-slate-500">
              Back to Sign In
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

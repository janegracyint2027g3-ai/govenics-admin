import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAdminAuth } from "@/context/AdminAuthContext";

export default function AuthCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { refreshAdmin } = useAdminAuth();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = params.get("code");
    const state = params.get("state");
    if (!code) {
      setError("Missing authorization code.");
      return;
    }

    (async () => {
      const resp = await fetch("/api/admin/auth/exchange-code", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, state }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data.success === false) {
        setError(data.error || "Cross-origin authentication failed.");
        return;
      }
      if (data.token) {
        sessionStorage.setItem("govenics_admin_jwt_v1", data.token);
      }
      await refreshAdmin();
      navigate("/", { replace: true });
    })();
  }, [params, navigate, refreshAdmin]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-md p-8 max-w-md w-full text-center space-y-4">
        <img src="/logo.png" alt="GOVENICS GRC" className="h-10 mx-auto" />
        {error ? (
          <>
            <h1 className="text-lg font-bold text-rose-700">Authentication Handoff Failed</h1>
            <p className="text-xs text-slate-600">{error}</p>
            <a
              href="/login"
              className="inline-block px-4 py-2 rounded-xl bg-gradient-to-r from-[#0C2D9C] to-[#4F46E5] text-white text-xs font-semibold"
            >
              Return to Admin Sign In
            </a>
          </>
        ) : (
          <>
            <div className="w-8 h-8 border-4 border-blue-200 border-t-[#0C2D9C] rounded-full animate-spin mx-auto" />
            <h1 className="text-base font-bold text-[#111827]">Verifying GOVENICS Admin Session...</h1>
            <p className="text-xs text-slate-500">Exchanging single-use authorization code securely.</p>
          </>
        )}
      </div>
    </div>
  );
}

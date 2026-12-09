import React, { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { Settings, Clock, Globe, ShieldCheck } from "lucide-react";

export default function AdminSettingsPage() {
  const { adminFetch, admin } = useAdminAuth();
  const [settings, setSettings] = useState<any>({
    siteName: "GOVENICS GRC",
    siteUrl: "https://govenics.com",
    timezone: "Asia/Kolkata",
    sessionTimeoutMinutes: 30,
    enforceFirstLoginPasswordChange: true,
    excludeLocalhostAnalytics: true,
  });
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const r = await adminFetch("/api/admin/settings");
      if (r.ok && r.data?.settings) setSettings(r.data.settings);
    })();
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await adminFetch("/api/admin/settings", { method: "POST", body: JSON.stringify(settings) });
    setMsg(r.ok ? "Platform settings saved." : r.error || "Save failed");
  };

  return (
    <AdminLayout title="Platform Settings">
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><Settings size={13} className="text-[#2457D6]" /> Platform Name</div>
            <div className="text-lg font-bold text-[#102D78] mt-1 truncate">{settings.siteName || "GOVENICS GRC"}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><Globe size={13} className="text-[#2457D6]" /> Timezone</div>
            <div className="text-lg font-bold text-[#102D78] mt-1 truncate">{settings.timezone || "Asia/Kolkata"}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><Clock size={13} className="text-[#2457D6]" /> Session Timeout</div>
            <div className="text-lg font-bold text-[#102D78] mt-1 tabular-nums">{settings.sessionTimeoutMinutes || 30} min</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><ShieldCheck size={13} className="text-[#2457D6]" /> Localhost Exclusion</div>
            <div className="text-lg font-bold text-[#102D78] mt-1">{settings.excludeLocalhostAnalytics ? "Enabled" : "Disabled"}</div>
          </div>
        </div>

        <form onSubmit={save} className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-6 max-w-2xl space-y-4">
        {msg && <div className="text-xs bg-blue-50 border border-blue-200 text-[#0C2D9C] px-4 py-2 rounded-xl">{msg}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold mb-1">Site Name</label>
            <input value={settings.siteName || ""} onChange={(e) => setSettings({ ...settings, siteName: e.target.value })} className="w-full border rounded-lg px-3 py-2" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Primary URL</label>
            <input value={settings.siteUrl || ""} onChange={(e) => setSettings({ ...settings, siteUrl: e.target.value })} className="w-full border rounded-lg px-3 py-2" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Timezone</label>
            <input value={settings.timezone || "Asia/Kolkata"} onChange={(e) => setSettings({ ...settings, timezone: e.target.value })} className="w-full border rounded-lg px-3 py-2" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Session Timeout (Minutes)</label>
            <input type="number" value={settings.sessionTimeoutMinutes || 30} onChange={(e) => setSettings({ ...settings, sessionTimeoutMinutes: Number(e.target.value) })} className="w-full border rounded-lg px-3 py-2" />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={Boolean(settings.excludeLocalhostAnalytics)} onChange={(e) => setSettings({ ...settings, excludeLocalhostAnalytics: e.target.checked })} />
          Exclude localhost &amp; development traffic from production analytics
        </label>

        {admin?.roleCode === "SUPER_ADMIN" ? (
          <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#102D78] hover:bg-[#2457D6] text-white text-xs font-semibold">
            Save Platform Settings
          </button>
        ) : (
          <div className="text-xs text-slate-500">Only SUPER_ADMIN can modify critical platform settings.</div>
        )}
      </form>
      </div>
    </AdminLayout>
  );
}

import { ShieldAlert } from "lucide-react";

export default function AccessDeniedPage() {
  const publicUrl = import.meta.env.VITE_PUBLIC_SITE_URL || "https://govnics-murex.vercel.app";
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-md p-8 max-w-md w-full text-center space-y-4">
        <ShieldAlert size={36} className="text-rose-600 mx-auto" />
        <h1 className="text-xl font-bold text-[#111827]">Access Denied</h1>
        <p className="text-xs text-slate-600">
          You do not have administrator permissions to access the GOVENICS Admin Portal.
        </p>
        <a
          href={publicUrl}
          className="inline-block px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0C2D9C] to-[#4F46E5] text-white text-xs font-semibold"
        >
          Return to GOVENICS Website
        </a>
      </div>
    </div>
  );
}

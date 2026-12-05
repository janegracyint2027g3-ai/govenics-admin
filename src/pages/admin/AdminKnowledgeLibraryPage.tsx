import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";

export default function AdminKnowledgeLibraryPage() {
  const { adminFetch } = useAdminAuth();
  const [docs, setDocs] = useState<any[]>([]);
  const [sources, setSources] = useState<any[]>([]);
  const [levelFilter, setLevelFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const r = await adminFetch("/api/admin/knowledge-library");
      if (r.ok && r.data) {
        setDocs(r.data.documents || []);
        setSources(r.data.sources || []);
      }
      setLoading(false);
    })();
  }, []);

  const filtered = docs.filter((d) => levelFilter === "all" || (d.government_level || "").toLowerCase() === levelFilter);

  return (
    <AdminLayout title="Knowledge Library">
      <div className="space-y-6">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: "Statutory Records", value: docs.length },
            { label: "Central Documents", value: docs.filter((d) => d.government_level === "Central").length },
            { label: "State Documents", value: docs.filter((d) => d.government_level === "State").length },
            { label: "Active Official Sources", value: sources.length },
          ].map((k) => (
            <div key={k.label} className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-sm">
              <div className="text-2xl font-bold text-[#0C2D9C]">{k.value}</div>
              <div className="text-xs text-slate-600 mt-1">{k.label}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <select value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)} className="text-xs border border-[#E2E8F0] rounded-xl px-3 py-2 bg-white">
            <option value="all">Central &amp; State</option>
            <option value="central">Central</option>
            <option value="state">State</option>
          </select>
          <a
            href={`${import.meta.env.VITE_PUBLIC_SITE_URL || "https://govnics-murex.vercel.app"}/grc/version-intelligence`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#0C2D9C] to-[#4F46E5] text-white text-xs font-semibold"
          >
            Open Version Intelligence
          </a>
        </div>

        <AdminDataTable
          title="Extracted Regulatory Documents"
          rows={filtered}
          loading={loading}
          exportFilename="govenics-knowledge-library.csv"
          columns={[
            { key: "document_id", label: "Doc ID" },
            { key: "title", label: "Title" },
            { key: "document_type", label: "Type" },
            { key: "issuing_authority", label: "Authority" },
            { key: "jurisdiction", label: "Jurisdiction" },
            { key: "verification_status", label: "Status", render: (r) => <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#0C2D9C] text-[11px]">{r.verification_status || "VERIFIED"}</span> },
          ]}
        />
      </div>
    </AdminLayout>
  );
}

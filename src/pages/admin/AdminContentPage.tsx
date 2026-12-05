import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";

export default function AdminContentPage() {
  const { adminFetch } = useAdminAuth();
  const [cmsRecords, setCmsRecords] = useState<any[]>([]);
  const [wpConfigured, setWpConfigured] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const r = await adminFetch("/api/admin/content");
      if (r.ok && r.data) {
        setCmsRecords([...(r.data.cmsRecords || []), ...(r.data.blogRecords || [])]);
        setWpConfigured(Boolean(r.data.wordpressConfigured));
      }
      setLoading(false);
    })();
  }, []);

  return (
    <AdminLayout title="Content Management">
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 flex items-center justify-between text-xs">
          <span>WordPress / CMS Integration: <strong className="text-[#0C2D9C]">{wpConfigured ? "Connected" : "Configured via CMSAPIService"}</strong></span>
          <span className="text-slate-500">{cmsRecords.length} mapped CMS records</span>
        </div>
        <AdminDataTable
          title="Published Compliance & Blog Content"
          rows={cmsRecords}
          loading={loading}
          exportFilename="govenics-cms-content.csv"
          columns={[
            { key: "document_id", label: "Record ID", render: (r) => r.document_id || r.slug || "—" },
            { key: "title", label: "Title" },
            { key: "wp_id", label: "WordPress ID", render: (r) => r.wp_id ?? "—" },
            { key: "offering", label: "Offering", render: (r) => r.offering || "Blog" },
            { key: "industry", label: "Industry", render: (r) => r.industry || "All" },
            { key: "action", label: "Status", render: (r) => <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#0C2D9C] text-[11px]">{r.action || "published"}</span> },
          ]}
        />
      </div>
    </AdminLayout>
  );
}

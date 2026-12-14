import { useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { BookOpen, FileText, Globe, Layers, ExternalLink, RefreshCw } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

const COLORS = ["#102D78", "#2457D6", "#3B82F6", "#60A5FA", "#93C5FD"];

export default function AdminContentPage() {
  const { adminFetch } = useAdminAuth();
  const [cmsRecords, setCmsRecords] = useState<any[]>([]);
  const [wpConfigured, setWpConfigured] = useState(false);
  const [wpCount, setWpCount] = useState<{ posts: number; pages: number } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const r = await adminFetch("/api/admin/content");
    if (r.ok && r.data) {
      setCmsRecords([...(r.data.cmsRecords || []), ...(r.data.blogRecords || [])]);
      setWpConfigured(Boolean(r.data.wordpressConnected || r.data.wordpressConfigured));
      if (r.data.liveWordpressCount) setWpCount(r.data.liveWordpressCount);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const offeringData = useMemo(() => {
    const map = new Map<string, number>();
    cmsRecords.forEach((r) => {
      const k = r.offering || "Blog";
      map.set(k, (map.get(k) || 0) + 1);
    });
    return Array.from(map.entries()).slice(0, 8).map(([name, value]) => ({ name, value }));
  }, [cmsRecords]);

  const industryData = useMemo(() => {
    const map = new Map<string, number>();
    cmsRecords.forEach((r) => {
      const k = r.industry || "All";
      map.set(k, (map.get(k) || 0) + 1);
    });
    return Array.from(map.entries()).slice(0, 6).map(([name, value]) => ({ name, value }));
  }, [cmsRecords]);

  const stats = [
    { label: "Total CMS Records", value: cmsRecords.length, icon: BookOpen },
    { label: "WordPress Pages", value: wpCount?.pages ?? 0, icon: Layers },
    { label: "WordPress Posts", value: wpCount?.posts ?? 0, icon: FileText },
    { label: "CMS Connection", value: wpConfigured ? "Live" : "Fallback", icon: Globe },
  ];

  return (
    <AdminLayout title="Content Management">
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#102D78] dark:text-white">
              <Globe size={16} className="text-[#2457D6]" />
              <span>WordPress CMS Connection (cms.govenics.com)</span>
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${wpConfigured ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                {wpConfigured ? "Connected" : "Fallback"}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Synced with <span className="font-mono">https://cms.govenics.com/wp-json/wp/v2</span> · Manage pages &amp; posts directly in WordPress Admin.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={load}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh CMS
            </button>
            <a
              href="https://cms.govenics.com/wp-admin/edit.php?post_type=page"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#102D78] text-white text-xs font-semibold hover:bg-[#2457D6]"
            >
              <span>Open WP Pages</span>
              <ExternalLink size={12} />
            </a>
            <a
              href="https://cms.govenics.com/wp-admin/edit.php"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#EAF1FF] text-[#102D78] text-xs font-semibold hover:bg-blue-100"
            >
              <span>Open WP Posts</span>
              <ExternalLink size={12} />
            </a>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.label} className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="p-2 rounded-lg bg-[#EAF1FF] text-[#102D78]"><Icon size={15} /></span>
                </div>
                <div className="text-2xl font-bold text-[#102D78] dark:text-blue-400 tabular-nums">{loading ? "—" : s.value}</div>
                <div className="text-xs text-slate-600 mt-0.5">{s.label}</div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-bold text-[#102D78] mb-3">Content by Offering</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={offeringData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#2457D6" radius={[6, 6, 0, 0]} name="Records" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-bold text-[#102D78] mb-3">Content by Industry</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={industryData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={42} outerRadius={75} label>
                    {industryData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <AdminDataTable
          title="Published Compliance & Blog Content"
          rows={cmsRecords}
          loading={loading}
          exportFilename="govenics-cms-content.csv"
          columns={[
            { key: "document_id", label: "Record ID", render: (r) => r.document_id || r.slug || "—" },
            {
              key: "title",
              label: "Title",
              render: (r) =>
                r.link ? (
                  <a href={r.link} target="_blank" rel="noopener noreferrer" className="text-[#102D78] hover:underline font-medium">
                    {r.title}
                  </a>
                ) : (
                  r.title
                ),
            },
            {
              key: "wp_id",
              label: "WordPress ID",
              render: (r) =>
                r.wp_id ? (
                  <a
                    href={`https://cms.govenics.com/wp-admin/post.php?post=${r.wp_id}&action=edit`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-xs text-[#2457D6] hover:underline"
                  >
                    #{r.wp_id} <ExternalLink size={11} />
                  </a>
                ) : (
                  "—"
                ),
            },
            { key: "offering", label: "Offering", render: (r) => r.offering || "Blog" },
            { key: "industry", label: "Industry", render: (r) => r.industry || "All" },
            { key: "action", label: "Status", render: (r) => <span className="px-2 py-0.5 rounded-full bg-[#EAF1FF] text-[#102D78] text-[11px] font-semibold">{r.action || "published"}</span> },
          ]}
        />
      </div>
    </AdminLayout>
  );
}

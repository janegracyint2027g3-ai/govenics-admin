import { useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { Library, Landmark, Building2, Globe } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

const COLORS = ["#102D78", "#2457D6", "#3B82F6", "#60A5FA"];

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

  const typeChart = useMemo(() => {
    const map = new Map<string, number>();
    docs.forEach((d) => {
      const t = d.document_type || "Act / Rule";
      map.set(t, (map.get(t) || 0) + 1);
    });
    return Array.from(map.entries()).slice(0, 8).map(([name, value]) => ({ name, value }));
  }, [docs]);

  const levelChart = useMemo(() => {
    const central = docs.filter((d) => d.government_level === "Central").length;
    const state = docs.filter((d) => d.government_level === "State").length;
    const other = Math.max(0, docs.length - central - state);
    return [
      { name: "Central", value: central },
      { name: "State", value: state },
      ...(other > 0 ? [{ name: "Other", value: other }] : []),
    ].filter((x) => x.value > 0);
  }, [docs]);

  const statCards = [
    { label: "Statutory Records", value: docs.length, icon: Library },
    { label: "Central Documents", value: docs.filter((d) => d.government_level === "Central").length, icon: Landmark },
    { label: "State Documents", value: docs.filter((d) => d.government_level === "State").length, icon: Building2 },
    { label: "Active Official Sources", value: sources.length, icon: Globe },
  ];

  return (
    <AdminLayout title="Knowledge Library">
      <div className="space-y-6">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {statCards.map((k) => {
            const Icon = k.icon;
            return (
              <div key={k.label} className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="p-2 rounded-lg bg-[#EAF1FF] text-[#102D78]"><Icon size={15} /></span>
                </div>
                <div className="text-2xl font-bold text-[#102D78] dark:text-blue-400 tabular-nums">{loading ? "—" : k.value}</div>
                <div className="text-xs text-slate-600 mt-0.5">{k.label}</div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-bold text-[#102D78] mb-3">Documents by Regulatory Type</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={typeChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#2457D6" radius={[6, 6, 0, 0]} name="Documents" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-bold text-[#102D78] mb-3">Jurisdiction Split (Central vs State)</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={levelChart} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={42} outerRadius={75} label>
                    {levelChart.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <select value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)} className="text-xs border border-[#E2E8F0] rounded-lg px-3 py-2 bg-white">
            <option value="all">Central &amp; State</option>
            <option value="central">Central</option>
            <option value="state">State</option>
          </select>
          <a
            href={`${import.meta.env.VITE_PUBLIC_SITE_URL || "https://govnics-murex.vercel.app"}/grc/version-intelligence`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-lg bg-[#102D78] hover:bg-[#2457D6] text-white text-xs font-semibold"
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
            { key: "verification_status", label: "Status", render: (r) => <span className="px-2 py-0.5 rounded-full bg-[#EAF1FF] text-[#102D78] text-[11px] font-semibold">{r.verification_status || "VERIFIED"}</span> },
          ]}
        />
      </div>
    </AdminLayout>
  );
}

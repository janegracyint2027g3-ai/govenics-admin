import { useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { ZoomIn, ZoomOut, Search, Network, GitBranch, Layers } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

export default function AdminKnowledgeGraphPage() {
  const { adminFetch } = useAdminAuth();
  const [kg, setKg] = useState<{ nodes: any[]; edges: any[] }>({ nodes: [], edges: [] });
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [selected, setSelected] = useState<any>(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    (async () => {
      const r = await adminFetch("/api/admin/knowledge-graph");
      if (r.ok && r.data?.knowledgeGraph) {
        setKg(r.data.knowledgeGraph);
        setSelected(r.data.knowledgeGraph.nodes?.[0] || null);
      }
    })();
  }, []);

  const nodeTypes = useMemo(() => Array.from(new Set(kg.nodes.map((n) => n.type))), [kg.nodes]);
  const visibleNodes = useMemo(() => {
    return kg.nodes
      .filter((n) => typeFilter === "all" || n.type === typeFilter)
      .filter((n) => !search || String(n.label).toLowerCase().includes(search.toLowerCase()))
      .slice(0, 48);
  }, [kg.nodes, typeFilter, search]);

  const positioned = useMemo(() => {
    const cx = 360;
    const cy = 240;
    return visibleNodes.map((n, i) => {
      const angle = (i / Math.max(visibleNodes.length, 1)) * Math.PI * 2;
      const radius = 120 + (i % 3) * 55;
      return { ...n, x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius };
    });
  }, [visibleNodes]);

  const posMap = useMemo(() => new Map(positioned.map((n) => [n.id, n])), [positioned]);
  const visibleEdges = useMemo(
    () => kg.edges.filter((e) => posMap.has(e.source) && posMap.has(e.target)).slice(0, 80),
    [kg.edges, posMap]
  );

  const connectedEdges = useMemo(
    () => (selected ? kg.edges.filter((e) => e.source === selected.id || e.target === selected.id) : []),
    [kg.edges, selected]
  );

  const nodeTypeChart = useMemo(() => {
    const map = new Map<string, number>();
    kg.nodes.forEach((n) => {
      const t = n.type || "Entity";
      map.set(t, (map.get(t) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [kg.nodes]);

  return (
    <AdminLayout title="Compliance Knowledge Graph">
      <div className="space-y-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><Network size={13} className="text-[#2457D6]" /> Total Graph Nodes</div>
            <div className="text-2xl font-bold text-[#102D78] mt-1 tabular-nums">{kg.nodes.length}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><GitBranch size={13} className="text-[#2457D6]" /> Total Relationships</div>
            <div className="text-2xl font-bold text-[#102D78] mt-1 tabular-nums">{kg.edges.length}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><Layers size={13} className="text-[#2457D6]" /> Entity Categories</div>
            <div className="text-2xl font-bold text-[#102D78] mt-1 tabular-nums">{nodeTypes.length}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
            <div className="text-xs text-slate-500">Visible Viewport Nodes</div>
            <div className="text-2xl font-bold text-[#102D78] mt-1 tabular-nums">{visibleNodes.length}</div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#102D78] mb-3">Knowledge Entity Distribution</h3>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={nodeTypeChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#2457D6" radius={[5, 5, 0, 0]} name="Nodes" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search nodes..." className="pl-8 pr-3 py-1.5 text-xs border rounded-lg" />
            </div>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="text-xs border rounded-lg px-2.5 py-1.5 bg-white">
              <option value="all">All Node Types ({kg.nodes.length})</option>
              {nodeTypes.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <button onClick={() => setZoom((z) => Math.max(0.6, z - 0.15))} className="p-1.5 border rounded-lg"><ZoomOut size={14} /></button>
            <span>{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((z) => Math.min(1.8, z + 0.15))} className="p-1.5 border rounded-lg"><ZoomIn size={14} /></button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-[#E2E8F0] p-4 overflow-auto">
            <svg width={720 * zoom} height={480 * zoom} viewBox="0 0 720 480" className="mx-auto">
              {visibleEdges.map((e, i) => {
                const s = posMap.get(e.source);
                const t = posMap.get(e.target);
                if (!s || !t) return null;
                return <line key={i} x1={s.x} y1={s.y} x2={t.x} y2={t.y} stroke="#CBD5E1" strokeWidth={1.2} />;
              })}
              {positioned.map((n) => {
                const isSel = selected?.id === n.id;
                return (
                  <g key={n.id} onClick={() => setSelected(n)} className="cursor-pointer">
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={isSel ? 11 : 8}
                      fill={isSel ? "#0C2D9C" : n.type === "Regulatory_Act" ? "#2563EB" : "#4F46E5"}
                    />
                    <text x={n.x + 12} y={n.y + 3} fontSize={9} fill="#1E293B">
                      {String(n.label).slice(0, 22)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
            <h3 className="text-sm font-bold">Node Inspector</h3>
            {selected ? (
              <div className="space-y-2 text-xs">
                <div className="px-2 py-1 rounded bg-blue-50 text-[#0C2D9C] font-semibold inline-block">{selected.type}</div>
                <div className="font-bold text-sm">{selected.label}</div>
                <div className="text-slate-500">ID: {selected.id}</div>
                <div className="pt-2 border-t">
                  <div className="font-semibold mb-1">Connected Relationships ({connectedEdges.length})</div>
                  <div className="space-y-1 max-h-56 overflow-y-auto">
                    {connectedEdges.slice(0, 15).map((e, idx) => (
                      <div key={idx} className="p-2 rounded bg-[#F8FAFC] border border-[#E2E8F0]">
                        <span className="font-semibold text-[#2563EB]">{e.relation}</span> → {e.source === selected.id ? e.target : e.source}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-400">Select a node in the graph to inspect relationships.</div>
            )}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

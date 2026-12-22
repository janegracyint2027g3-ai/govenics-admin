import { useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { Target, CheckCircle2, Sparkles, TrendingUp, LayoutGrid, Table2, X } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";

const BLUE_PALETTE = ["#08142E", "#0C1B3A", "#102D78", "#1D4ED8", "#2457D6", "#3B82F6", "#0EA5E9", "#60A5FA"];
const BLUE_TOOLTIP_PROPS = {
  contentStyle: { backgroundColor: "#0C1B3A", borderColor: "#1E3A8A", borderRadius: "10px", color: "#FFFFFF", fontSize: "12px" },
  labelStyle: { color: "#FFFFFF", fontWeight: 700 },
  itemStyle: { color: "#BAE6FD", fontWeight: 600 },
};

const STAGES = ["New", "Contacted", "Qualified", "Proposal", "Negotiation", "Converted", "Lost"];

export default function AdminLeadsPage() {
  const { adminFetch, hasPermission } = useAdminAuth();
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"table" | "kanban">("table");
  const [stageFilter, setStageFilter] = useState("all");
  const [selectedLead, setSelectedLead] = useState<any | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const r = await adminFetch("/api/admin/leads");
    if (r.ok && r.data) setLeads(r.data.leads || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const updateLead = async (row: any, status: string) => {
    const r = await adminFetch("/api/admin/leads", {
      method: "PATCH",
      body: JSON.stringify({ id: row.id, status, assigned_to: row.raw_payload?.assigned_to || "Sales Lead" }),
    });
    if (r.ok) {
      setMsg(`Lead updated to ${status}.`);
      load();
    }
  };

  const kpis = useMemo(() => {
    const total = leads.length;
    const qualified = leads.filter((l) => ["Qualified", "Proposal", "Negotiation"].includes(l.status)).length;
    const converted = leads.filter((l) => l.status === "Converted").length;
    const scores = leads.map((l) => Number(l.raw_payload?.lead_score)).filter((n) => !Number.isNaN(n));
    const avgScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    const convRate = total > 0 ? Math.round((converted / total) * 100) : 0;
    return [
      { label: "Total Leads", value: total, icon: Target },
      { label: "Qualified Pipeline", value: qualified, icon: Sparkles },
      { label: "Converted Deals", value: converted, icon: CheckCircle2 },
      { label: "Avg Lead Score / Conv", value: `${avgScore} · ${convRate}%`, icon: TrendingUp },
    ];
  }, [leads]);

  const filtered = useMemo(
    () => leads.filter((l) => stageFilter === "all" || (l.status || "New") === stageFilter),
    [leads, stageFilter]
  );

  const stageChartData = useMemo(() => {
    const map = new Map<string, number>();
    leads.forEach((l) => {
      const s = l.status || "New";
      map.set(s, (map.get(s) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [leads]);

  const sourceChartData = useMemo(() => {
    const map = new Map<string, number>();
    filtered.forEach((l) => {
      const src = l.lead_source || "Website";
      map.set(src, (map.get(src) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [filtered]);

  return (
    <AdminLayout title="Lead Management">
      <div className="space-y-5">
        {msg && <div className="text-xs bg-[#EAF1FF] border border-blue-200 text-[#102D78] font-semibold px-4 py-2.5 rounded-xl">{msg}</div>}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {kpis.map((k) => {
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

        {/* Blue-Family Interactive Lead Charts (Click stage bar to filter table/kanban) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-extrabold text-[#102D78] mb-1">Lead Pipeline by Stage</h3>
            <p className="text-[11px] text-slate-500 mb-3">Click any stage bar to filter leads below</p>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stageChartData}
                  onClick={(e: any) => {
                    if (e?.activeLabel) {
                      setStageFilter(stageFilter === e.activeLabel ? "all" : String(e.activeLabel));
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip {...BLUE_TOOLTIP_PROPS} />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]} name="Leads" className="cursor-pointer">
                    {stageChartData.map((entry, idx) => (
                      <Cell
                        key={entry.name}
                        fill={BLUE_PALETTE[idx % BLUE_PALETTE.length]}
                        opacity={stageFilter !== "all" && stageFilter !== entry.name ? 0.35 : 1}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-extrabold text-[#102D78] mb-1">Lead Source Distribution</h3>
            <p className="text-[11px] text-slate-500 mb-3">
              Connected to stage filter ({stageFilter === "all" ? "All Stages" : stageFilter})
            </p>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={sourceChartData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={72} paddingAngle={3} label>
                    {sourceChartData.map((_, idx) => (
                      <Cell key={idx} fill={BLUE_PALETTE[idx % BLUE_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip {...BLUE_TOOLTIP_PROPS} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* View Toggle & Stage Filter */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="text-xs border border-[#E2E8F0] rounded-lg px-3 py-1.5 bg-white"
            >
              <option value="all">All Pipeline Stages</option>
              {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-1.5 bg-[#F5F7FB] p-1 rounded-lg border border-[#E2E8F0]">
            <button
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold ${
                viewMode === "table" ? "bg-[#102D78] text-white" : "text-slate-600"
              }`}
            >
              <Table2 size={13} /> Table
            </button>
            <button
              onClick={() => setViewMode("kanban")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold ${
                viewMode === "kanban" ? "bg-[#102D78] text-white" : "text-slate-600"
              }`}
            >
              <LayoutGrid size={13} /> Kanban
            </button>
          </div>
        </div>

        {viewMode === "table" ? (
          <AdminDataTable
            title="Incoming Leads (Website & Campaigns)"
            rows={filtered}
            loading={loading}
            exportFilename="govenics-leads.csv"
            columns={[
              {
                key: "full_name",
                label: "Lead",
                render: (r) => (
                  <button onClick={() => setSelectedLead(r)} className="text-left font-semibold text-[#102D78] hover:underline">
                    {r.full_name}
                  </button>
                ),
              },
              { key: "email", label: "Email" },
              { key: "company", label: "Company" },
              { key: "lead_source", label: "Source" },
              { key: "score", label: "Score", render: (r) => r.raw_payload?.lead_score ?? "—" },
              {
                key: "status",
                label: "Stage",
                render: (r) =>
                  hasPermission("leads:manage") ? (
                    <select
                      value={r.status || "New"}
                      onChange={(e) => updateLead(r, e.target.value)}
                      className="text-xs border border-[#E2E8F0] rounded-lg px-2 py-1 bg-white"
                    >
                      {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-[#EAF1FF] text-[#102D78] text-[11px]">{r.status}</span>
                  ),
              },
              { key: "created_at", label: "Captured", render: (r) => new Date(r.created_at).toLocaleDateString() },
            ]}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3 overflow-x-auto">
            {STAGES.map((stage) => {
              const stageLeads = leads.filter((l) => (l.status || "New") === stage);
              return (
                <div key={stage} className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-3 space-y-2.5 min-w-[200px]">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-bold text-[#102D78]">{stage}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EAF1FF] text-[#2457D6] tabular-nums">
                      {stageLeads.length}
                    </span>
                  </div>
                  <div className="space-y-2 max-h-[420px] overflow-y-auto">
                    {stageLeads.map((l) => (
                      <div key={l.id} className="p-2.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0] text-xs space-y-1">
                        <button onClick={() => setSelectedLead(l)} className="font-bold text-[#102D78] hover:underline text-left block truncate w-full">
                          {l.full_name}
                        </button>
                        <div className="text-[11px] text-slate-600 truncate">{l.company || l.email}</div>
                        <div className="text-[10px] text-slate-400">{l.lead_source || "Website"}</div>
                        {hasPermission("leads:manage") && (
                          <select
                            value={l.status || "New"}
                            onChange={(e) => updateLead(l, e.target.value)}
                            className="w-full mt-1 text-[11px] border border-[#E2E8F0] rounded px-1.5 py-1 bg-white"
                          >
                            {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        )}
                      </div>
                    ))}
                    {stageLeads.length === 0 && <div className="text-[11px] text-slate-400 text-center py-4">Empty</div>}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Lead Detail Drawer */}
        {selectedLead && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end">
            <div className="bg-white dark:bg-slate-900 w-full max-w-md h-full overflow-y-auto p-6 shadow-2xl space-y-4">
              <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-3">
                <div>
                  <div className="text-[11px] font-bold uppercase text-[#2457D6]">Lead Intelligence</div>
                  <h3 className="text-lg font-bold text-[#102D78]">{selectedLead.full_name}</h3>
                  <div className="text-xs text-slate-500">{selectedLead.email}</div>
                </div>
                <button onClick={() => setSelectedLead(null)}><X size={18} className="text-slate-400" /></button>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F5F7FB] border border-[#E2E8F0] text-xs space-y-1.5">
                <div><span className="text-slate-500">Company:</span> <strong>{selectedLead.company || "—"}</strong></div>
                <div><span className="text-slate-500">Source:</span> <strong>{selectedLead.lead_source || "Website"}</strong></div>
                <div><span className="text-slate-500">Score:</span> <strong>{selectedLead.raw_payload?.lead_score ?? "—"}</strong></div>
                <div><span className="text-slate-500">Assigned To:</span> <strong>{selectedLead.raw_payload?.assigned_to || "Sales Lead"}</strong></div>
                <div><span className="text-slate-500">Stage:</span> <strong>{selectedLead.status || "New"}</strong></div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

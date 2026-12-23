import { useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { Play, Bot, CheckCircle2, Cpu, Activity, Sparkles, ExternalLink, ShieldCheck } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

const COLORS = ["#102D78", "#2457D6", "#3B82F6", "#60A5FA"];

const TARGET_ROLES = [
  "CCO",
  "CEO",
  "CM",
  "CO",
  "LEG",
  "DH",
  "FO (EHS)",
  "FO (HR)",
  "FO (Finance)",
  "FO (Clinical)",
  "FO (IT)",
  "IA",
];

const INDUSTRY_OPTIONS = [
  "Healthcare & Pharmaceuticals",
  "Manufacturing & Industrial",
  "IT, Software & Digital Services",
  "Banking, Financial Services & Insurance (BFSI)",
  "Construction, Real Estate & Infrastructure",
  "Logistics, Retail & Hospitality",
];

const STATE_OPTIONS = [
  "Tamil Nadu",
  "Kerala",
  "Karnataka",
  "Maharashtra",
  "Telangana",
  "Gujarat",
  "Delhi / NCR",
  "Andhra Pradesh",
  "West Bengal",
  "Uttar Pradesh",
];

export default function AdminAgentsPage() {
  const { adminFetch, hasPermission } = useAdminAuth();
  const [stages, setStages] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [targets, setTargets] = useState<any[]>([]);
  const [templates, setTemplates] = useState<Array<{ id: string; name: string; description: string }>>([]);
  const [selectedTargetIdx, setSelectedTargetIdx] = useState<number>(0);
  const [agentForm, setAgentForm] = useState({
    templateId: "auto",
    targetRole: "CCO",
    industrySector: "Healthcare & Pharmaceuticals",
    country: "India",
    state: "Tamil Nadu",
    city: "",
    employeeCount: "50",
    businessRegistrationType: "Private Limited Company (Pvt Ltd)",
    jiraAssigneeEmail: "janegracy.int2027g3@gmail.com",
  });
  const [runningAgents, setRunningAgents] = useState(false);
  const [agentResult, setAgentResult] = useState<any>(null);
  const [selectedAgentCategory, setSelectedAgentCategory] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const [r, tRes] = await Promise.all([
      adminFetch("/api/admin/agents"),
      adminFetch("/api/admin/agents/target-users"),
    ]);
    if (r.ok && r.data) {
      setStages(r.data.workflowMap?.stages || []);
      setJobs(r.data.automationJobs || []);
      setLogs(r.data.executionLogs || []);
    }
    if (tRes.ok && Array.isArray(tRes.data?.targets)) {
      const list = tRes.data.targets;
      setTargets(list);
      if (Array.isArray(tRes.data?.templates)) setTemplates(tRes.data.templates);
      if (list.length > 0) {
        const first = list[0];
        setAgentForm((prev) => ({
          ...prev,
          industrySector: first.industrySector || prev.industrySector,
          country: first.country || "India",
          state: first.state || "Tamil Nadu",
          city: first.city || "",
          employeeCount: String(first.employeeCount || 50),
          businessRegistrationType: first.businessRegistrationType || prev.businessRegistrationType,
        }));
      }
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleSelectTarget = (idx: number) => {
    setSelectedTargetIdx(idx);
    const t = targets[idx];
    if (!t) return;
    setAgentForm((prev) => ({
      ...prev,
      industrySector: t.industrySector || prev.industrySector,
      country: t.country || "India",
      state: t.state || "Tamil Nadu",
      city: t.city || "",
      employeeCount: String(t.employeeCount || 50),
      businessRegistrationType: t.businessRegistrationType || prev.businessRegistrationType,
    }));
  };

  const handleRunWorklistAgents = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = targets[selectedTargetIdx];
    setRunningAgents(true);
    setMsg(null);
    setAgentResult(null);
    try {
      const r = await adminFetch("/api/admin/agents/generate-worklist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: target?.userId,
          companyId: target?.companyId,
          fullName: target?.fullName || "Compliance Owner",
          email: target?.email || "",
          companyName: target?.companyName || "GOVENICS Organization",
          subIndustry: target?.subIndustry || "",
          industrySector: agentForm.industrySector,
          country: agentForm.country,
          state: agentForm.state,
          city: agentForm.city,
          employeeCount: Number(agentForm.employeeCount) || 50,
          businessRegistrationType: agentForm.businessRegistrationType,
          targetRole: agentForm.targetRole,
          templateId: agentForm.templateId,
          jiraAssigneeEmail: agentForm.jiraAssigneeEmail,
        }),
      });
      if (r.ok && r.data) {
        setAgentResult(r.data);
        setSelectedAgentCategory("all");
        setMsg(
          `5-Agent Pipeline Completed: ${r.data.worklist?.length || 0} obligations generated for ${r.data.targetUser?.fullName} (${r.data.targetUser?.role}) -> Workflow synced & Jira GV updated (${r.data.jiraSummary?.createdCount || 0} created, ${r.data.jiraSummary?.skippedCount || 0} linked).`
        );
      } else {
        setMsg(r.error || "Multi-agent worklist generation failed.");
      }
    } finally {
      setRunningAgents(false);
    }
  };

  const triggerJob = async (automationType: string) => {
    if (!window.confirm(`Trigger ${automationType} automation workflow?`)) return;
    const r = await adminFetch("/api/automation/trigger", {
      method: "POST",
      body: JSON.stringify({ automationType }),
    });
    setMsg(r.ok ? `Triggered ${automationType} workflow.` : r.error || "Trigger failed");
    load();
  };

  const statusChart = useMemo(() => {
    const map = new Map<string, number>();
    logs.forEach((l) => {
      const s = l.execution_status || "Completed";
      map.set(s, (map.get(s) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [logs]);

  const processedChart = useMemo(
    () =>
      logs.slice(0, 10).map((l) => ({
        name: String(l.job_name || l.execution_id || "Job").slice(0, 16),
        records: Number(l.records_processed || 0),
      })),
    [logs]
  );

  const stats = [
    { label: "Automation Jobs", value: jobs.length, icon: Bot },
    { label: "Active Schedules", value: jobs.filter((j) => j.is_enabled).length, icon: CheckCircle2 },
    { label: "Pipeline Stages", value: stages.length, icon: Cpu },
    { label: "Execution Runs", value: logs.length, icon: Activity },
  ];

  return (
    <AdminLayout title="Agents & Workflows">
      <div className="space-y-6">
        {msg && <div className="text-xs bg-[#EAF1FF] border border-blue-200 text-[#102D78] font-semibold px-4 py-2.5 rounded-xl">{msg}</div>}

        {/* ── 5-AGENT COMPLIANCE WORKLIST GENERATOR (ADMIN -> COMPLIANCE APP WORKFLOW + JIRA GV) ── */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#CBD5E1] shadow-xs overflow-hidden">
          <div className="bg-gradient-to-r from-[#0C1B3A] via-[#102D78] to-[#2457D6] px-5 py-4 text-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Sparkles size={18} />
              </div>
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-blue-200">
                  5-Agent Autonomous GRC Orchestrator
                </div>
                <h2 className="text-base font-black">
                  Generate Role &amp; Location Compliance Worklist → Sync Compliance App &amp; Jira
                </h2>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-bold">
              {targets.length} Registered User Profiles Loaded
            </span>
          </div>

          <form onSubmit={handleRunWorklistAgents} className="p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <label className="space-y-1 lg:col-span-2">
                <span className="font-bold text-slate-700">Target User &amp; Organization (Setup Status) *</span>
                <select
                  value={selectedTargetIdx}
                  onChange={(e) => handleSelectTarget(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold text-[#0C1B3A]"
                >
                  {targets.length === 0 ? (
                    <option value={0}>Loading registered users...</option>
                  ) : (
                    targets.map((t, idx) => (
                      <option key={`${t.userId}-${idx}`} value={idx}>
                        {t.setupCompleted ? "[Setup Completed ✓] " : "[Setup Pending] "}
                        {t.fullName} ({t.companyName}) — {t.state || t.country} · {t.industrySector}
                      </option>
                    ))
                  )}
                </select>
              </label>

              <label className="space-y-1 lg:col-span-2">
                <span className="font-bold text-slate-700">Compliance Worklist Template *</span>
                <select
                  value={agentForm.templateId}
                  onChange={(e) => setAgentForm((f) => ({ ...f, templateId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-[#0C2D9C]"
                >
                  {(templates.length > 0
                    ? templates
                    : [{ id: "auto", name: "Auto-Match from Organization Setup Profile", description: "" }]
                  ).map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700">Target Governance Role *</span>
                <select
                  value={agentForm.targetRole}
                  onChange={(e) => setAgentForm((f) => ({ ...f, targetRole: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-[#102D78]"
                >
                  {TARGET_ROLES.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700">Employee Count (Thresholds)</span>
                <input
                  type="number"
                  min={1}
                  value={agentForm.employeeCount}
                  onChange={(e) => setAgentForm((f) => ({ ...f, employeeCount: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700">Industry Sector</span>
                <select
                  value={agentForm.industrySector}
                  onChange={(e) => setAgentForm((f) => ({ ...f, industrySector: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
                >
                  {!INDUSTRY_OPTIONS.includes(agentForm.industrySector) && agentForm.industrySector && (
                    <option value={agentForm.industrySector}>{agentForm.industrySector}</option>
                  )}
                  {INDUSTRY_OPTIONS.map((ind) => (
                    <option key={ind} value={ind}>{ind}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700">Country</span>
                <select
                  value={agentForm.country}
                  onChange={(e) => setAgentForm((f) => ({ ...f, country: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
                >
                  <option value="India">India</option>
                  <option value="United States">United States</option>
                  <option value="United Kingdom">United Kingdom</option>
                  <option value="United Arab Emirates">United Arab Emirates</option>
                  <option value="Singapore">Singapore</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700">State / Jurisdiction</span>
                {agentForm.country === "India" ? (
                  <select
                    value={agentForm.state}
                    onChange={(e) => setAgentForm((f) => ({ ...f, state: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
                  >
                    {!STATE_OPTIONS.includes(agentForm.state) && agentForm.state && (
                      <option value={agentForm.state}>{agentForm.state}</option>
                    )}
                    {STATE_OPTIONS.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={agentForm.state}
                    onChange={(e) => setAgentForm((f) => ({ ...f, state: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  />
                )}
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700">Jira Assignee Email (GV)</span>
                <input
                  type="email"
                  value={agentForm.jiraAssigneeEmail}
                  onChange={(e) => setAgentForm((f) => ({ ...f, jiraAssigneeEmail: e.target.value }))}
                  placeholder="janegracy.int2027g3@gmail.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-[11px] text-slate-500">
                Agents analyze <strong>Industry + Country/State Jurisdiction + Headcount Thresholds + Target Role</strong>, then write directly to <strong>Compliance App Workflows</strong> &amp; <strong>Jira Project GV</strong>.
              </div>
              <button
                type="submit"
                disabled={runningAgents || targets.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0C2D9C] hover:bg-[#102D78] disabled:opacity-50 text-white text-xs font-extrabold shadow-xs transition"
              >
                <Bot size={14} />
                <span>{runningAgents ? "Running 5-Agent Pipeline..." : "Run 5 Agents → Generate & Sync"}</span>
              </button>
            </div>
          </form>

          {agentResult && (
            <div className="border-t border-slate-200 p-5 bg-[#F8FAFC] space-y-4">
              {/* 5-Agent Execution Trace */}
              <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
                {(agentResult.agentTrace || []).map((step: any) => (
                  <div key={step.agent} className="p-3 rounded-xl bg-white border border-blue-200 space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-extrabold text-[#0C2D9C] uppercase tracking-wide truncate">
                        {step.agent}
                      </span>
                      <ShieldCheck size={13} className={step.status === "Completed" ? "text-emerald-600 shrink-0" : "text-amber-600 shrink-0"} />
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">{step.summary}</p>
                  </div>
                ))}
              </div>

              {/* Categorized & Grouped Compliance Cards (Matching GOVENICS Function-Wise Card Design) */}
              {(() => {
                const list: any[] = Array.isArray(agentResult.worklist) ? agentResult.worklist : [];
                const groupMap = new Map<
                  string,
                  { name: string; items: any[]; toDo: number; inProg: number; inReview: number; done: number; owner: string; reviewer: string }
                >();
                for (const w of list) {
                  const cat = String(w.department || "Statutory Compliance");
                  const cur = groupMap.get(cat) || {
                    name: cat,
                    items: [] as any[],
                    toDo: 0,
                    inProg: 0,
                    inReview: 0,
                    done: 0,
                    owner: w.responsibleRole || "FO",
                    reviewer: w.accountableRole || "CCO",
                  };
                  cur.items.push(w);
                  if (w.status === "Completed") cur.done += 1;
                  else if (w.status === "In Review") cur.inReview += 1;
                  else if (w.status === "In Progress") cur.inProg += 1;
                  else cur.toDo += 1;
                  groupMap.set(cat, cur);
                }
                const groups = Array.from(groupMap.values()).sort((a, b) => b.items.length - a.items.length);
                const visibleItems =
                  selectedAgentCategory === "all"
                    ? list
                    : list.filter((w) => String(w.department || "Statutory Compliance") === selectedAgentCategory);

                return (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-black text-[#0C1B3A]">
                          Categorized Compliance Worklist ({groups.length} Categories · {list.length} Obligations)
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Click any category card to filter obligations below · Synced to Compliance Workflows &amp; Jira Project GV.
                        </p>
                      </div>
                      {selectedAgentCategory !== "all" && (
                        <button
                          type="button"
                          onClick={() => setSelectedAgentCategory("all")}
                          className="px-3 py-1 rounded-lg bg-[#EAF1FF] text-[#0C2D9C] text-[11px] font-extrabold border border-blue-200"
                        >
                          Show All Categories ({list.length})
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {groups.map((g) => {
                        const pct = g.items.length > 0 ? Math.round((g.done / g.items.length) * 100) : 0;
                        const active = selectedAgentCategory === g.name;
                        return (
                          <div
                            key={g.name}
                            onClick={() => setSelectedAgentCategory(active ? "all" : g.name)}
                            className={`cursor-pointer bg-white rounded-2xl p-4 border transition-all flex flex-col justify-between gap-3 ${
                              active
                                ? "border-[#0C2D9C] ring-2 ring-[#0C2D9C]/20 shadow-sm"
                                : "border-slate-200 hover:border-[#0C2D9C] shadow-2xs"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5 min-w-0">
                                <div className="w-9 h-9 rounded-xl bg-[#EAF1FF] border border-blue-200 text-[#0C2D9C] flex items-center justify-center shrink-0">
                                  <ShieldCheck size={17} />
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs font-black text-[#0C1B3A] truncate">{g.name}</div>
                                  <div className="text-[10px] text-slate-500">{g.items.length} applicable rules</div>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="text-sm font-black text-[#0C2D9C] tabular-nums">{pct}%</div>
                                <div className="text-[8px] font-extrabold uppercase text-slate-400">COMPLETE</div>
                              </div>
                            </div>

                            <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                              <div className="h-full rounded-full bg-[#2457D6]" style={{ width: `${pct}%` }} />
                            </div>

                            <div className="grid grid-cols-4 gap-1.5 text-center">
                              <div className="py-1 rounded-lg bg-slate-50 border border-slate-200">
                                <div className="text-[11px] font-black text-[#0C1B3A] tabular-nums">{g.toDo}</div>
                                <div className="text-[8px] font-bold text-slate-500">To Do</div>
                              </div>
                              <div className="py-1 rounded-lg bg-blue-50/70 border border-blue-200">
                                <div className="text-[11px] font-black text-[#0C2D9C] tabular-nums">{g.inProg}</div>
                                <div className="text-[8px] font-bold text-[#0C2D9C]">In Prog</div>
                              </div>
                              <div className="py-1 rounded-lg bg-amber-50/70 border border-amber-200">
                                <div className="text-[11px] font-black text-amber-800 tabular-nums">{g.inReview}</div>
                                <div className="text-[8px] font-bold text-amber-700">In Review</div>
                              </div>
                              <div className="py-1 rounded-lg bg-emerald-50/70 border border-emerald-200">
                                <div className="text-[11px] font-black text-emerald-800 tabular-nums">{g.done}</div>
                                <div className="text-[8px] font-bold text-emerald-700">Done</div>
                              </div>
                            </div>

                            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
                              <span className="text-slate-500">
                                Owner: <strong className="text-[#0C1B3A]">{g.owner}</strong> · Reviewer:{" "}
                                <strong className="text-[#0C1B3A]">{g.reviewer}</strong>
                              </span>
                              <span className="font-extrabold text-[#0C2D9C]">{active ? "Filtered ✓" : "Filter →"}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Categorized Obligations Table */}
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                        <span className="font-extrabold text-[#0C1B3A]">
                          {selectedAgentCategory === "all" ? "All Categorized Obligations" : selectedAgentCategory} ({visibleItems.length}) · Role: {agentResult.targetUser?.role} · {agentResult.targetUser?.location}
                        </span>
                        <span className="text-[11px] font-bold text-[#2457D6]">
                          Jira GV: {agentResult.jiraSummary?.createdCount || 0} Created · {agentResult.jiraSummary?.skippedCount || 0} Linked
                        </span>
                      </div>
                      <div className="overflow-x-auto max-h-72 overflow-y-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-slate-50 text-[10px] font-extrabold uppercase text-slate-500 border-b border-slate-200 sticky top-0">
                            <tr>
                              <th className="py-2 px-3">Category</th>
                              <th className="py-2 px-3">Obligation</th>
                              <th className="py-2 px-3">Jurisdiction</th>
                              <th className="py-2 px-3">Role (R / A)</th>
                              <th className="py-2 px-3">Due Date</th>
                              <th className="py-2 px-3">Risk</th>
                              <th className="py-2 px-3">Jira Issue</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {visibleItems.map((w: any) => (
                              <tr key={w.templateId} className="hover:bg-blue-50/40">
                                <td className="py-2 px-3 whitespace-nowrap">
                                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[#0C1B3A] text-[10px] font-extrabold">
                                    {w.department}
                                  </span>
                                </td>
                                <td className="py-2 px-3">
                                  <div className="font-bold text-[#0C1B3A]">{w.complianceName}</div>
                                  <div className="text-[10px] text-slate-500">{w.actAndRule} · {w.authority}</div>
                                </td>
                                <td className="py-2 px-3 whitespace-nowrap text-[11px] font-semibold text-[#102D78]">{w.jurisdiction}</td>
                                <td className="py-2 px-3 whitespace-nowrap text-[11px] font-bold text-[#2457D6]">
                                  R: {w.responsibleRole} · A: {w.accountableRole}
                                </td>
                                <td className="py-2 px-3 whitespace-nowrap tabular-nums text-[11px]">{w.dueDate}</td>
                                <td className="py-2 px-3 whitespace-nowrap">
                                  <span className="px-2 py-0.5 rounded-full bg-[#EAF1FF] text-[#102D78] text-[10px] font-extrabold">
                                    {w.riskClassification}
                                  </span>
                                </td>
                                <td className="py-2 px-3 whitespace-nowrap">
                                  {w.jiraIssueKey ? (
                                    <a
                                      href={`https://isiwebadmin26.atlassian.net/browse/${w.jiraIssueKey}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0C2D9C] text-white text-[10px] font-extrabold hover:bg-[#2457D6]"
                                    >
                                      {w.jiraIssueKey} <ExternalLink size={9} />
                                    </a>
                                  ) : (
                                    <span className="text-[10px] text-slate-400">Synced to Workflow</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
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
            <h3 className="text-sm font-bold text-[#102D78] mb-3">Execution Status Distribution</h3>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusChart} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={72} label>
                    {statusChart.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-bold text-[#102D78] mb-3">Records Processed per Run</h3>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={processedChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="records" fill="#2457D6" radius={[5, 5, 0, 0]} name="Records" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {jobs.map((j) => (
            <div key={j.job_name} className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#102D78]">{j.job_name}</span>
                <span className="px-2 py-0.5 rounded-full bg-[#EAF1FF] text-[#102D78] text-[10px] font-semibold">
                  {j.is_enabled ? "ACTIVE" : "PAUSED"}
                </span>
              </div>
              <div className="text-[11px] text-slate-500">Schedule: {j.cron_expression} ({j.timezone})</div>
              {hasPermission("agents:execute") && (
                <button onClick={() => triggerJob(j.automation_type)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2457D6] hover:bg-[#102D78] text-white text-xs font-semibold">
                  <Play size={12} /> Run Workflow
                </button>
              )}
            </div>
          ))}
        </div>

        <AdminDataTable
          title="Multi-Agent Compliance Pipeline"
          rows={stages}
          loading={loading}
          exportFilename="govenics-agent-pipeline.csv"
          columns={[
            { key: "stage", label: "Stage" },
            { key: "agent", label: "Agent Name" },
            { key: "output", label: "Pipeline Output" },
          ]}
        />

        <AdminDataTable
          title="Recent Automation Execution Logs"
          rows={logs}
          loading={loading}
          exportFilename="govenics-agent-executions.csv"
          columns={[
            { key: "execution_id", label: "Execution ID" },
            { key: "job_name", label: "Job" },
            { key: "execution_status", label: "Status" },
            { key: "records_processed", label: "Processed" },
            { key: "started_at", label: "Started", render: (r) => new Date(r.started_at).toLocaleString() },
          ]}
        />
      </div>
    </AdminLayout>
  );
}

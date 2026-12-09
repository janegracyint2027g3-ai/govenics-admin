import { useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { Play, Bot, CheckCircle2, Cpu, Activity } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

const COLORS = ["#102D78", "#2457D6", "#3B82F6", "#60A5FA"];

export default function AdminAgentsPage() {
  const { adminFetch, hasPermission } = useAdminAuth();
  const [stages, setStages] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const r = await adminFetch("/api/admin/agents");
    if (r.ok && r.data) {
      setStages(r.data.workflowMap?.stages || []);
      setJobs(r.data.automationJobs || []);
      setLogs(r.data.executionLogs || []);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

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

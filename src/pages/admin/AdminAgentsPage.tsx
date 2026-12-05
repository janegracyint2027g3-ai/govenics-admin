import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { Play } from "lucide-react";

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

  return (
    <AdminLayout title="Agents & Workflows">
      <div className="space-y-6">
        {msg && <div className="text-xs bg-blue-50 border border-blue-200 text-[#0C2D9C] px-4 py-2.5 rounded-xl">{msg}</div>}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {jobs.map((j) => (
            <div key={j.job_name} className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">{j.job_name}</span>
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#0C2D9C] text-[10px] font-semibold">
                  {j.is_enabled ? "ACTIVE" : "PAUSED"}
                </span>
              </div>
              <div className="text-[11px] text-slate-500">Schedule: {j.cron_expression} ({j.timezone})</div>
              {hasPermission("agents:execute") && (
                <button onClick={() => triggerJob(j.automation_type)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs">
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

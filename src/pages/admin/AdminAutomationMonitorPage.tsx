import { useState, useEffect } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { useAdminAuth } from "@/context/AdminAuthContext";
import {
  Activity,
  Clock,
  Play,
  RefreshCw,
  RotateCcw,
  Power,
  FileSpreadsheet,
  Server,
} from "lucide-react";

interface AutomationJob {
  job_name: string;
  automation_type: "daily" | "weekly" | "monthly";
  cron_expression: string;
  timezone: string;
  is_enabled: boolean;
  last_run_at: string | null;
  next_run_at: string | null;
}

interface ExecutionLog {
  execution_id: string;
  job_name: string;
  automation_type: string;
  execution_status: string;
  started_at: string;
  completed_at: string | null;
  duration_ms: number | null;
  records_processed: number;
  records_failed: number;
  error_message: string | null;
}

interface ReportLog {
  report_id: string;
  report_type: string;
  reporting_period: string;
  generation_status: string;
  generated_at: string;
  delivery_status: string;
}

function StatusPill({ status }: { status: string }) {
  const s = String(status || "").toUpperCase();
  const cls =
    s === "ACTIVE" || s === "SUCCESS" || s === "COMPLETED" || s === "SENT"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : s === "FAILED" || s === "DISABLED"
        ? "bg-rose-50 text-rose-700 border-rose-200"
        : "bg-amber-50 text-amber-700 border-amber-200";
  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${cls}`}>
      {status}
    </span>
  );
}

export default function AdminAutomationMonitorPage() {
  const { adminFetch } = useAdminAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    const r = await adminFetch("/api/admin/automation/overview");
    if (r.ok && r.data?.success) {
      setData(r.data);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const postAction = async (endpoint: string, payload: Record<string, unknown>, label: string) => {
    setBusyAction(label);
    setFeedback(null);
    try {
      const r = await adminFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setFeedback(r.data?.message || r.data?.error || `${label} completed.`);
      await loadOverview();
    } catch (e: any) {
      setFeedback(e?.message || "Request failed");
    } finally {
      setBusyAction(null);
    }
  };

  const overview = data?.overview || {};
  const jobs: AutomationJob[] = data?.jobs || [];
  const execLogs: ExecutionLog[] = data?.executionLogs || [];
  const reportLogs: ReportLog[] = data?.reportLogs || [];
  const syncMon = data?.syncMonitoring || {};

  const getJob = (type: "daily" | "weekly" | "monthly") =>
    jobs.find((j) => j.automation_type === type);

  const getLatestReport = (type: "daily" | "weekly" | "monthly") =>
    reportLogs.find((r) => r.report_type === type);

  return (
    <AdminLayout title="Automation Monitor">
      <div className="space-y-6">
        {/* Header */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#2457D6] bg-[#EAF1FF] px-2.5 py-1 rounded-full mb-2">
              <Server size={13} /> Supabase Edge Functions &amp; Cron Scheduler
            </div>
            <h2 className="text-lg font-bold text-[#102D78] dark:text-white">
              Automation &amp; Reporting Monitor
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Daily, Weekly &amp; Monthly IST schedules, background sync health, and execution logs
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => postAction("/api/admin/automation/retry", {}, "Retry Failed Syncs")}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg shadow-sm disabled:opacity-50"
            >
              <RotateCcw size={13} /> Retry Failed Jobs
            </button>
            <button
              onClick={loadOverview}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#102D78] hover:bg-[#2457D6] text-white text-xs font-semibold rounded-lg transition-colors"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
            </button>
          </div>
        </div>

        {feedback && (
          <div className="rounded-xl border border-blue-200 bg-[#EAF1FF] px-4 py-2.5 text-xs font-semibold text-[#102D78]">
            {feedback}
          </div>
        )}

        {/* System Overview */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            { label: "Edge Functions", value: overview.totalEdgeFunctions ?? 8, cls: "text-[#102D78]" },
            { label: "Active Cron Jobs", value: overview.activeCronJobs ?? 0, cls: "text-[#2457D6]" },
            { label: "Total Executions", value: overview.totalExecutions ?? 0, cls: "text-[#102D78]" },
            { label: "Successful Runs", value: overview.successfulExecutions ?? 0, cls: "text-emerald-700" },
            { label: "Failed Runs", value: overview.failedExecutions ?? 0, cls: "text-rose-700" },
            {
              label: "Last Successful Run",
              value: overview.lastSuccessfulExecution
                ? new Date(overview.lastSuccessfulExecution).toLocaleDateString()
                : "—",
              cls: "text-[#2457D6]",
            },
            {
              label: "Next Scheduled",
              value:
                typeof overview.nextScheduledExecution === "string"
                  ? overview.nextScheduledExecution
                  : "01:00 AM IST",
              cls: "text-slate-700",
            },
          ].map((c) => (
            <div
              key={c.label}
              className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-3.5 shadow-xs"
            >
              <div className={`text-lg font-bold truncate tabular-nums ${c.cls}`}>{c.value}</div>
              <div className="text-[11px] font-medium text-slate-500 mt-1">{c.label}</div>
            </div>
          ))}
        </div>

        {/* Daily / Weekly / Monthly Automation Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {(["daily", "weekly", "monthly"] as const).map((type) => {
            const job = getJob(type);
            const latestRep = getLatestReport(type);
            const title = `${type.charAt(0).toUpperCase() + type.slice(1)} Automation`;
            return (
              <div
                key={type}
                className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] shadow-xs p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#102D78] dark:text-white flex items-center gap-2">
                    <Clock size={15} className="text-[#2457D6]" /> {title}
                  </h3>
                  <StatusPill status={job?.is_enabled ? "ACTIVE" : "DISABLED"} />
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  <div>
                    Cron (UTC):{" "}
                    <code className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                      {job?.cron_expression || "—"}
                    </code>{" "}
                    ({job?.timezone || "Asia/Kolkata"})
                  </div>
                  <div>
                    Last Execution:{" "}
                    {job?.last_run_at ? new Date(job.last_run_at).toLocaleString() : "Not yet run"}
                  </div>
                  <div>
                    Report Status: <strong>{latestRep?.generation_status || "Pending"}</strong> (
                    {latestRep?.reporting_period || "—"})
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-2">
                  <button
                    onClick={() =>
                      postAction("/api/admin/automation/trigger", { automationType: type }, `Trigger ${type}`)
                    }
                    disabled={busyAction !== null}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2457D6] hover:bg-[#102D78] text-white text-xs font-semibold rounded-lg disabled:opacity-50"
                  >
                    <Play size={12} /> Run Now
                  </button>
                  {job && (
                    <button
                      onClick={() =>
                        postAction(
                          "/api/admin/automation/toggle",
                          { jobName: job.job_name, isEnabled: !job.is_enabled },
                          `Toggle ${type}`
                        )
                      }
                      disabled={busyAction !== null}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg disabled:opacity-50"
                    >
                      <Power size={12} /> {job.is_enabled ? "Disable" : "Enable"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Background Sync Monitoring */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] shadow-xs p-5">
          <h3 className="text-sm font-bold text-[#102D78] dark:text-white flex items-center gap-2 mb-3">
            <FileSpreadsheet size={16} className="text-[#2457D6]" /> Background Synchronization Health
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Status</div>
              <div className="font-bold text-[#102D78] mt-0.5">
                {syncMon.ok ? "Connected" : "Degraded / Unconfigured"}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
              <div className="text-emerald-700">Synced Jobs</div>
              <div className="font-bold text-emerald-900 mt-0.5">{syncMon.counts?.synced ?? 0}</div>
            </div>
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
              <div className="text-amber-700">Pending Jobs</div>
              <div className="font-bold text-amber-900 mt-0.5">{syncMon.counts?.pending ?? 0}</div>
            </div>
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200">
              <div className="text-rose-700">Failed / Exhausted</div>
              <div className="font-bold text-rose-900 mt-0.5">
                {(syncMon.counts?.failed ?? 0) + (syncMon.counts?.exhausted ?? 0)}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#EAF1FF] border border-blue-200">
              <div className="text-[#2457D6]">Queued Retries</div>
              <div className="font-bold text-[#102D78] mt-0.5">{(data?.retryQueue || []).length}</div>
            </div>
          </div>
        </div>

        {/* Execution Logs & Generated Reports */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#102D78] dark:text-white flex items-center gap-2">
                <Activity size={15} className="text-[#2457D6]" /> Recent Execution Logs
              </h3>
              <span className="text-xs text-slate-400">{execLogs.length} entries</span>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-left">Job</th>
                    <th className="px-3 py-2 text-left">Status</th>
                    <th className="px-3 py-2 text-left">Records</th>
                    <th className="px-3 py-2 text-left">Started</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                        Loading execution logs...
                      </td>
                    </tr>
                  ) : execLogs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                        No execution logs recorded yet.
                      </td>
                    </tr>
                  ) : (
                    execLogs.map((log) => (
                      <tr key={log.execution_id}>
                        <td className="px-3 py-2 font-medium text-slate-900">{log.automation_type}</td>
                        <td className="px-3 py-2">
                          <StatusPill status={log.execution_status} />
                        </td>
                        <td className="px-3 py-2 text-slate-600">{log.records_processed}</td>
                        <td className="px-3 py-2 text-slate-500">
                          {new Date(log.started_at).toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#102D78] dark:text-white">Generated Reports</h3>
              <span className="text-xs text-slate-400">{reportLogs.length} reports</span>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-left">Report ID</th>
                    <th className="px-3 py-2 text-left">Period</th>
                    <th className="px-3 py-2 text-left">Generation</th>
                    <th className="px-3 py-2 text-left">Email Delivery</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reportLogs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                        No generated reports logged yet.
                      </td>
                    </tr>
                  ) : (
                    reportLogs.map((r) => (
                      <tr key={r.report_id}>
                        <td className="px-3 py-2 font-mono text-slate-900">{r.report_id}</td>
                        <td className="px-3 py-2 text-slate-600">{r.reporting_period}</td>
                        <td className="px-3 py-2">
                          <StatusPill status={r.generation_status} />
                        </td>
                        <td className="px-3 py-2 text-slate-600">{r.delivery_status}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

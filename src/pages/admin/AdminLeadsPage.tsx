import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { useAdminAuth } from "@/context/AdminAuthContext";

const STAGES = ["New", "Contacted", "Qualified", "Proposal", "Negotiation", "Converted", "Lost"];

export default function AdminLeadsPage() {
  const { adminFetch, hasPermission } = useAdminAuth();
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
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

  return (
    <AdminLayout title="Lead Management">
      <div className="space-y-4">
        {msg && <div className="text-xs bg-blue-50 border border-blue-200 text-[#0C2D9C] px-4 py-2.5 rounded-xl">{msg}</div>}
        <AdminDataTable
          title="Incoming Leads (Website & Campaigns)"
          rows={leads}
          loading={loading}
          exportFilename="govenics-leads.csv"
          columns={[
            { key: "full_name", label: "Name" },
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
                  <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#0C2D9C] text-[11px]">{r.status}</span>
                ),
            },
            { key: "created_at", label: "Captured", render: (r) => new Date(r.created_at).toLocaleDateString() },
          ]}
        />
      </div>
    </AdminLayout>
  );
}

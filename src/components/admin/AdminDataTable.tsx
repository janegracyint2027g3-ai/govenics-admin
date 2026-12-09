import React, { useMemo, useState } from "react";
import { Download, Search, ChevronUp, ChevronDown } from "lucide-react";

export interface ColumnDef<T> {
  key: string;
  label: string;
  render?: (row: T) => React.ReactNode;
  sortValue?: (row: T) => string | number;
}

interface AdminDataTableProps<T> {
  title: string;
  rows: T[];
  columns: ColumnDef<T>[];
  loading?: boolean;
  emptyMessage?: string;
  exportFilename?: string;
  pageSize?: number;
}

export function AdminDataTable<T extends Record<string, any>>({
  title,
  rows,
  columns,
  loading = false,
  emptyMessage = "No records found.",
  exportFilename = "govenics-export.csv",
  pageSize = 10,
}: AdminDataTableProps<T>) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let out = !q
      ? rows
      : rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q));

    if (sortKey) {
      const col = columns.find((c) => c.key === sortKey);
      out = [...out].sort((a, b) => {
        const av = col?.sortValue ? col.sortValue(a) : String(a[sortKey] ?? "");
        const bv = col?.sortValue ? col.sortValue(b) : String(b[sortKey] ?? "");
        const cmp = av < bv ? -1 : av > bv ? 1 : 0;
        return sortAsc ? cmp : -cmp;
      });
    }
    return out;
  }, [rows, query, sortKey, sortAsc, columns]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const exportCsv = () => {
    const headers = columns.map((c) => `"${c.label.replace(/"/g, '""')}"`).join(",");
    const body = filtered
      .map((r) =>
        columns
          .map((c) => `"${String(r[c.key] ?? "").replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\n");
    const blob = new Blob([headers + "\n" + body], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = exportFilename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#102D78] dark:text-white">{title}</h2>
          <p className="text-[11px] text-slate-500 tabular-nums">{filtered.length} records</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Filter table..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#E2E8F0] hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download size={13} /> CSV
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-[#E2E8F0] dark:divide-slate-800 text-xs">
          <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 uppercase text-[11px]">
            <tr>
              {columns.map((c) => (
                <th
                  key={c.key}
                  onClick={() => {
                    if (sortKey === c.key) setSortAsc(!sortAsc);
                    else {
                      setSortKey(c.key);
                      setSortAsc(true);
                    }
                  }}
                  className="px-4 py-3 text-left font-semibold cursor-pointer select-none whitespace-nowrap"
                >
                  <span className="inline-flex items-center gap-1">
                    {c.label}
                    {sortKey === c.key && (sortAsc ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
            {loading ? (
              <tr><td colSpan={columns.length} className="px-4 py-10 text-center text-slate-400">Loading records...</td></tr>
            ) : paged.length === 0 ? (
              <tr><td colSpan={columns.length} className="px-4 py-10 text-center text-slate-400">{emptyMessage}</td></tr>
            ) : (
              paged.map((row, idx) => (
                <tr key={row.id || idx} className="hover:bg-blue-50/30 dark:hover:bg-slate-800/40">
                  {columns.map((c) => (
                    <td key={c.key} className="px-4 py-3 align-middle">
                      {c.render ? c.render(row) : String(row[c.key] ?? "—")}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="px-5 py-3 border-t border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between text-xs">
          <span className="text-slate-500">Page {page} of {totalPages}</span>
          <div className="flex gap-1.5">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-2.5 py-1 rounded border border-[#E2E8F0] disabled:opacity-40"
            >
              Prev
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-2.5 py-1 rounded border border-[#E2E8F0] disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

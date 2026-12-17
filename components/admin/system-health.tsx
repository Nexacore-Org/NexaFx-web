"use client";

import { useQuery } from "@tanstack/react-query";
import { getSystemHealth } from "@/lib/api/admin-health";
import AdminDate from "@/components/admin/admin-date";

const TONE = { up: "text-green-700", degraded: "text-amber-700", down: "text-red-700", unknown: "text-zinc-500" };
// #1384: status must be readable without colour.
export const STATUS_TEXT = {
  up: { label: "Operational", icon: "✔" },
  degraded: { label: "Degraded", icon: "▲" },
  down: { label: "Down", icon: "✖" },
  unknown: { label: "Unknown", icon: "?" },
};

export function formatAge(iso: string, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (!Number.isFinite(seconds)) return "";
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  return `${Math.floor(seconds / 3600)}h ago`;
}

export default function SystemHealth({ intervalMs = 30_000 }: { intervalMs?: number }) {
  const { data, isPending, isError, refetch, dataUpdatedAt } = useQuery({
    queryKey: ["admin", "system-health"],
    queryFn: getSystemHealth,
    refetchInterval: intervalMs,
  });

  if (isPending) return <p role="status" aria-busy="true" className="text-sm">Checking services…</p>;
  if (isError)
    return (
      <div role="alert" className="space-y-2 text-sm">
        <p>Could not load system health.</p>
        <button type="button" onClick={() => refetch()} className="rounded-md border px-3 py-1.5">Retry</button>
      </div>
    );

  return (
    <div className="space-y-2 text-sm">
      <p className="text-muted-foreground">Refreshes every {Math.round(intervalMs / 1000)}s · last update <AdminDate value={new Date(dataUpdatedAt).toISOString()} withTime /></p>
      <table className="w-full border-collapse">
        <thead><tr className="border-b text-left"><th className="py-2">Service</th><th>Status</th><th>Latency</th><th>Last checked</th></tr></thead>
        <tbody>
          {data.map((s) => (
            <tr key={s.name} className="border-b">
              <td className="py-2">{s.name}</td>
              <td className={TONE[s.status]}>
                <span aria-hidden="true">{STATUS_TEXT[s.status].icon}</span> {STATUS_TEXT[s.status].label}
              </td>
              <td>{s.latencyMs === null ? "-" : `${s.latencyMs} ms`}</td>
              <td>{s.checkedAt ? <><AdminDate value={s.checkedAt} withTime /> <span className="text-muted-foreground">({formatAge(s.checkedAt)})</span></> : "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

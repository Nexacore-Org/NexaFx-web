"use client";

import { useState } from "react";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { addDisputeNote, resolveDispute, type Dispute } from "@/lib/api/admin-ops";

export default function DisputeTable({ initial }: { initial: Dispute[] }) {
  const [disputes, setDisputes] = useState(initial);
  const [resolving, setResolving] = useState<{ d: Dispute; resolution: "refund" | "reject" } | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  // #1382: pending and errors are tracked per dispute id.
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const replace = (d: Dispute) => setDisputes((all) => all.map((x) => (x.id === d.id ? d : x)));
  const run = (id: string, fn: () => Promise<Dispute>) => {
    if (pending[id]) return Promise.resolve();
    setPending((p) => ({ ...p, [id]: true }));
    setErrors((e) => ({ ...e, [id]: "" }));
    return fn()
      .then(replace)
      .catch((e: Error) => setErrors((all) => ({ ...all, [id]: e.message || "Request failed" })))
      .finally(() => setPending((p) => ({ ...p, [id]: false })));
  };

  if (!disputes.length) return <p className="py-8 text-center text-muted-foreground">No disputes.</p>;
  return (
    <div className="space-y-4">
      {disputes.map((d) => (
        <section key={d.id} aria-busy={!!pending[d.id]} className="space-y-2 rounded-lg border p-4 text-sm">
          <p className="font-medium">{d.transactionId} · {d.status}</p>
          <p>{d.reason}</p>
          <ul className="list-disc pl-5">{d.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (notes[d.id]?.trim()) void run(d.id, () => addDisputeNote(d.id, notes[d.id])).then(() => setNotes((n) => ({ ...n, [d.id]: "" }))); }}>
            <label className="sr-only" htmlFor={`note-${d.id}`}>Add note</label>
            <input id={`note-${d.id}`} value={notes[d.id] ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [d.id]: e.target.value }))} className="flex-1 rounded-md border px-2 py-1" placeholder="Add a note" />
            <button type="submit" disabled={!!pending[d.id]} className="rounded-md border px-3 py-1 disabled:opacity-50">Add note</button>
          </form>
          {errors[d.id] && <p role="alert" className="text-red-600">{errors[d.id]}</p>}
          {d.status === "open" && (
            <div className="flex gap-2">
              <button type="button" disabled={!!pending[d.id]} className="rounded-md border px-3 py-1 disabled:opacity-50" onClick={() => setResolving({ d, resolution: "refund" })}>Refund</button>
              <button type="button" disabled={!!pending[d.id]} className="rounded-md border px-3 py-1 disabled:opacity-50" onClick={() => setResolving({ d, resolution: "reject" })}>Reject</button>
            </div>
          )}
        </section>
      ))}
      <ConfirmDialog
        open={!!resolving}
        title={resolving?.resolution === "refund" ? "Refund this dispute?" : "Reject this dispute?"}
        confirmLabel="Resolve"
        onCancel={() => setResolving(null)}
        onConfirm={() => { if (resolving) void run(resolving.d.id, () => resolveDispute(resolving.d.id, resolving.resolution)); setResolving(null); }}
      />
    </div>
  );
}

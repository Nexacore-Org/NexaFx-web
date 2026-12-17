"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { createDispute, disputesEnabled, type DisputeReason, type Transaction } from "@/lib/api/transactions";

const REASONS: { value: DisputeReason; label: string }[] = [
  { value: "not_received", label: "Recipient did not receive the funds" },
  { value: "wrong_amount", label: "Wrong amount" },
  { value: "charged_but_failed", label: "Charged but the transaction failed" },
  { value: "other", label: "Something else" },
];

/** #1387: "Report a problem" on completed and failed transactions. */
export function ReportProblemButton({ tx }: { tx: Transaction }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<DisputeReason>("not_received");
  const [description, setDescription] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [disputeStatus, setDisputeStatus] = useState<string | null>(null);

  if (!disputesEnabled || tx.status === "pending") return null;
  if (disputeStatus) return <p role="status" className="text-sm">Problem reported · status: {disputeStatus}</p>;

  const submit = async () => {
    if (description.trim().length < 10) return setError("Please describe the problem (at least 10 characters).");
    setPending(true);
    setError(null);
    try {
      setDisputeStatus((await createDispute(tx.id, { reason, description: description.trim() })).status);
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send your report. Try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="rounded border px-3 py-2 text-sm">Report a problem</button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Report a problem" description="Tell us what went wrong with this transaction.">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <label className="block text-sm">Reason
            <select value={reason} onChange={(e) => setReason(e.target.value as DisputeReason)} className="mt-1 w-full rounded border px-2 py-1">
              {REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          <label className="block text-sm">Description
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className="mt-1 w-full rounded border px-2 py-1" />
          </label>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={pending} className="rounded border px-3 py-2 text-sm disabled:opacity-50">{pending ? "Sending…" : "Send report"}</button>
        </form>
      </Dialog>
    </>
  );
}

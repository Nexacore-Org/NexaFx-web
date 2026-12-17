"use client";

import { useState } from "react";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { createAnnouncement, deleteAnnouncement, toggleAnnouncement, type Announcement } from "@/lib/api/admin-ops";

export default function AnnouncementManager({ initial }: { initial: Announcement[] }) {
  const [items, setItems] = useState(initial);
  const [draft, setDraft] = useState({ title: "", body: "" });
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Announcement | null>(null);
  // #1383: "create" or an announcement id while its request runs; errors are keyed the same way.
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const track = <T,>(key: string, work: () => Promise<T>) => {
    if (busy[key]) return;
    setBusy((b) => ({ ...b, [key]: true }));
    setErrors((e) => ({ ...e, [key]: "" }));
    void work()
      .catch((e: Error) => setErrors((all) => ({ ...all, [key]: e.message || "Request failed" })))
      .finally(() => setBusy((b) => ({ ...b, [key]: false })));
  };

  return (
    <div className="space-y-4 text-sm">
      <button type="button" className="rounded-md border px-3 py-1.5" onClick={() => setCreating(true)}>New announcement</button>
      <ul className="space-y-2">
        {items.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-4 rounded-lg border p-3">
            <div><p className="font-medium">{a.title}</p><p className="text-muted-foreground">{a.body}</p></div>
            {errors[a.id] && <p role="alert" className="text-red-600">{errors[a.id]}</p>}
            <div className="flex gap-2">
              <button type="button" role="switch" disabled={!!busy[a.id]} aria-checked={a.active} aria-label={`Active: ${a.title}`} className="rounded-md border px-3 py-1"
                onClick={() => track(a.id, () => toggleAnnouncement(a.id, !a.active).then((u) => setItems((all) => all.map((x) => (x.id === u.id ? u : x)))))}>
                {a.active ? "Active" : "Inactive"}
              </button>
              <button type="button" disabled={!!busy[a.id]} className="rounded-md border px-3 py-1 text-red-600 disabled:opacity-50" onClick={() => setDeleting(a)}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
      <ConfirmDialog open={creating} title="New announcement" confirmLabel="Create" confirmDisabled={!draft.title.trim() || !draft.body.trim()} busy={!!busy.create}
        onCancel={() => setCreating(false)}
        onConfirm={() => track("create", () => createAnnouncement(draft).then((a) => { setItems((all) => [a, ...all]); setDraft({ title: "", body: "" }); setCreating(false); }))}>
        {errors.create && <p role="alert" className="text-red-600">{errors.create}</p>}
        <label className="block">Title<input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className="mt-1 w-full rounded-md border px-2 py-1" /></label>
        <label className="mt-2 block">Message<textarea value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} className="mt-1 w-full rounded-md border px-2 py-1" /></label>
      </ConfirmDialog>
      <ConfirmDialog open={!!deleting} tone="danger" title={`Delete "${deleting?.title}"?`} confirmLabel="Delete" onCancel={() => setDeleting(null)}
        onConfirm={() => { const d = deleting!; setDeleting(null); track(d.id, () => deleteAnnouncement(d.id).then(() => setItems((all) => all.filter((x) => x.id !== d.id)))); }} />
    </div>
  );
}

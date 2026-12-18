"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { Dialog } from "@/components/ui/dialog";
import {
  createApiKey,
  listApiKeys,
  revokeApiKey,
  type ApiKey,
  type CreatedApiKey,
} from "@/lib/api/api-keys";

const API_KEYS_QUERY_KEY = ["api-keys"] as const;

function stripSecret(created: CreatedApiKey): ApiKey {
  const { secret: _secret, ...metadata } = created;
  void _secret;
  return metadata;
}

function formatLastUsed(value: string | null | undefined): string {
  if (!value) return "Never used";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never used";
  return `Last used ${date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  })}`;
}

/**
 * Key management UI for accounts whose backend exposes API-key endpoints.
 *
 * HARD RULE: the full secret is only ever present in `revealed`, which is
 * local state that is cleared when the reveal dialog closes. Nothing is
 * written to localStorage/sessionStorage and nothing is re-fetched, so a
 * key can be copied once and never shown again.
 */
export default function ApiKeyManager() {
  const queryClient = useQueryClient();

  const {
    data: keys = [],
    isLoading,
    isError: isLoadError,
    error: loadError,
  } = useQuery({
    queryKey: API_KEYS_QUERY_KEY,
    queryFn: listApiKeys,
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [revealed, setRevealed] = useState<CreatedApiKey | null>(null);
  const [copied, setCopied] = useState(false);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);
  const [revokingBusy, setRevokingBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const closeReveal = () => {
    setRevealed(null);
    setCopied(false);
  };

  const closeCreate = () => {
    setCreateOpen(false);
    setName("");
    setError(null);
  };

  const closeRevoke = () => {
    if (revokingBusy) return;
    setRevoking(null);
    setRevokeError(null);
  };

  async function onCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const created = await createApiKey({ name: name.trim() });
      // Show the secret once, then keep only the metadata in the list.
      const metadata = stripSecret(created);
      queryClient.setQueryData<ApiKey[]>(API_KEYS_QUERY_KEY, (prev = []) => [
        ...prev,
        metadata,
      ]);
      setRevealed(created);
      closeCreate();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create key");
    } finally {
      setCreating(false);
    }
  }

  async function onConfirmRevoke() {
    if (!revoking || revokingBusy) return;
    setRevokingBusy(true);
    setRevokeError(null);
    setError(null);
    try {
      await revokeApiKey(revoking.id);
      queryClient.setQueryData<ApiKey[]>(API_KEYS_QUERY_KEY, (prev = []) =>
        prev.filter((key) => key.id !== revoking.id),
      );
      setRevoking(null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to revoke key";
      setRevokeError(message);
      setError(message);
    } finally {
      setRevokingBusy(false);
    }
  }

  async function copySecret(secret: string) {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const displayError =
    error ??
    (isLoadError
      ? loadError instanceof Error
        ? loadError.message
        : "Failed to load API keys"
      : null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-zinc-600 dark:text-zinc-400">
          API keys let your systems act on your behalf. Treat a key like a
          password.
        </p>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          Create key
        </button>
      </div>

      {displayError && (
        <p
          role="alert"
          className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {displayError}
        </p>
      )}

      {isLoading ? (
        <p className="rounded-lg border border-zinc-200 px-4 py-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          Loading API keys…
        </p>
      ) : keys.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
          No API keys yet.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {keys.map((key) => (
            <li
              key={key.id}
              className="flex flex-wrap items-center justify-between gap-3 p-4"
            >
              <div className="min-w-0 space-y-1">
                <p className="truncate text-sm font-medium">{key.name}</p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="font-mono">{key.prefix}…</span>
                  <span>{formatLastUsed(key.lastUsedAt)}</span>
                </div>
                {key.scopes && key.scopes.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {key.scopes.map((scope) => (
                      <span
                        key={scope}
                        className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-[11px] text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                      >
                        {scope}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setRevokeError(null);
                  setRevoking(key);
                }}
                disabled={revokingBusy && revoking?.id === key.id}
                className="rounded border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
              >
                {revokingBusy && revoking?.id === key.id
                  ? "Revoking…"
                  : "Revoke"}
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Create */}
      <Dialog
        open={createOpen}
        onClose={closeCreate}
        title="Create API key"
        description="Give the key a name so you can recognise it later."
      >
        <form onSubmit={onCreate} className="space-y-4">
          <div>
            <label
              htmlFor="api-key-name"
              className="mb-1 block text-sm font-medium"
            >
              Name
            </label>
            <input
              id="api-key-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={creating}
              className="w-full rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={closeCreate}
              disabled={creating}
              className="rounded border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating || name.trim().length === 0}
              className="rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {creating ? "Creating…" : "Create"}
            </button>
          </div>
        </form>
      </Dialog>

      {/* One-time reveal */}
      <Dialog
        open={revealed !== null}
        onClose={closeReveal}
        title="Copy your API key"
        description="This is the only time the full key is shown. Store it somewhere safe."
      >
        {revealed && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded border border-zinc-300 bg-zinc-50 p-3 dark:border-zinc-700 dark:bg-zinc-900">
              <code className="min-w-0 flex-1 font-mono text-xs break-all">
                {revealed.secret}
              </code>
              <button
                type="button"
                onClick={() => copySecret(revealed.secret)}
                className="shrink-0 rounded border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-white dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={copied}
                onChange={(event) => setCopied(event.target.checked)}
                className="mt-0.5"
              />
              I&apos;ve stored this key somewhere safe
            </label>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={closeReveal}
                className="rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Revoke confirmation */}
      <Dialog
        open={revoking !== null}
        onClose={closeRevoke}
        title="Revoke this key?"
        description="Anything using this key will stop working immediately. This cannot be undone."
      >
        <div className="space-y-4">
          <p className="text-sm">
            <span className="font-medium">{revoking?.name}</span> (
            {revoking?.prefix}…)
          </p>
          {revokeError && (
            <p
              role="alert"
              className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
            >
              {revokeError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={closeRevoke}
              disabled={revokingBusy}
              className="rounded border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirmRevoke}
              disabled={revokingBusy}
              className="rounded bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {revokingBusy ? "Revoking…" : "Revoke"}
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

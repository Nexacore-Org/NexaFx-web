"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";

import { Dialog } from "@/components/ui/dialog";
import { FormError } from "./settings-section";
import {
  type DataExportRequest,
  type ExportStatus,
  requestDataExport,
  getDataExportStatus,
} from "@/lib/api/user";

const STATUS_KEYS: ExportStatus[] = ["requested", "preparing", "ready", "expired"];

function statusLabel(status: ExportStatus, t: (key: string) => string): string {
  return STATUS_KEYS.includes(status) ? t(`status.${status}`) : status;
}

/**
 * Self-service "download my data" request.
 *
 * The user re-enters their password to confirm the request; the password is
 * never persisted. While the backend prepares the archive, the status is
 * polled until it is ready to download or has expired.
 */
export default function DataExport() {
  const t = useTranslations("settingsForms.dataExport");
  const [open, setOpen] = useState(false);
  const [exportInfo, setExportInfo] = useState<DataExportRequest | null>(null);
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const close = () => {
    setOpen(false);
    setPassword("");
    setError(null);
  };

  useEffect(() => {
    let mounted = true;
    async function fetchLatest() {
      try {
        const latest = await getDataExportStatus();
        if (mounted) {
          setExportInfo(latest);
          setLoadError(null);
        }
      } catch {
        if (mounted) {
          setLoadError(t("loadFailed"));
        }
      }
    }
    fetchLatest();
    return () => {
      mounted = false;
    };
  }, [reloadKey]);

  const pollingRequestId =
    exportInfo?.status === "requested" || exportInfo?.status === "preparing"
      ? exportInfo.requestId
      : null;

  // Poll while an export is being prepared. State is only updated from the
  // async callback, never synchronously inside the effect body.
  useEffect(() => {
    if (!pollingRequestId) return;
    const id = setInterval(async () => {
      try {
        const updated = await getDataExportStatus(pollingRequestId);
        if (updated) {
          setExportInfo(updated);
        }
      } catch {
        // Ignore transient polling errors; the next tick retries.
      }
    }, 5000);
    return () => clearInterval(id);
  }, [pollingRequestId]);

  const isPending =
    exportInfo?.status === "requested" || exportInfo?.status === "preparing";
  const isPolling = isPending;
  const canDownload =
    exportInfo?.status === "ready" && Boolean(exportInfo.downloadUrl);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await requestDataExport(password);
      setExportInfo(res);
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("requestFailed"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-zinc-600 dark:text-zinc-400">
          {t("intro")}
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={isPending}
          className="rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          {t("request")}
        </button>
      </div>

      {loadError && (
        <div role="alert" className="flex items-center gap-3 text-sm text-red-600">
          <span>{loadError}</span>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="rounded border px-3 py-1">
            {t("retry")}
          </button>
        </div>
      )}

      <Dialog
        open={open}
        onClose={close}
        title={t("dialogTitle")}
        description={t("dialogDescription")}
      >
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label
              className="mb-1 block text-sm font-medium"
              htmlFor="data-export-password"
            >
              {t("password")}
            </label>
            <input
              id="data-export-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={loading}
              className="w-full rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </div>

          <FormError message={error} />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={close}
              disabled={loading}
              className="rounded border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {t("cancel")}
            </button>
            <button
              type="submit"
              disabled={loading || password.length === 0}
              className="rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {loading ? t("requesting") : t("request")}
            </button>
          </div>
        </form>
      </Dialog>

      {exportInfo && (
        <div className="space-y-2 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
          <div className="flex items-center justify-between">
            <p className="text-sm">
              <span className="font-medium">{t("statusHeading")}</span>{" "}
              {statusLabel(exportInfo.status, t)}
            </p>
            {isPolling && (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {t("checking")}
              </p>
            )}
          </div>
          {canDownload && exportInfo.downloadUrl && (
            <a
              href={exportInfo.downloadUrl}
              download
              className="inline-flex items-center justify-center rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {t("download")}
            </a>
          )}
          {exportInfo.status === "expired" && (
            <p className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm dark:border-amber-800 dark:bg-amber-950/40">
              {t("expired")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

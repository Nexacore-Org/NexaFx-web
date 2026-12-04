"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Dialog } from "@/components/ui/dialog";
import { FormError } from "./settings-section";
import { queryKeys } from "@/lib/query-keys";
import {
  type DataExportRequest,
  type ExportStatus,
  requestDataExport,
  getDataExportStatus,
} from "@/lib/api/user";

const POLL_INTERVAL_MS = 5000;
const MAX_POLL_FAILURES = 3;

function isPollingStatus(status?: ExportStatus): boolean {
  return status === "requested" || status === "preparing";
}

function isDocumentVisible(): boolean {
  if (typeof document === "undefined") return true;
  return !document.hidden && document.visibilityState !== "hidden";
}

function statusLabel(status: ExportStatus): string {
  switch (status) {
    case "requested":
      return "Requested";
    case "preparing":
      return "Preparing";
    case "ready":
      return "Ready";
    case "expired":
      return "Expired";
    default:
      return status;
  }
}

/**
 * Self-service "download my data" request.
 *
 * The user re-enters their password to confirm the request; the password is
 * never persisted. While the backend prepares the archive, the status is
 * polled until it is ready to download, has expired, or repeatedly fails.
 */
export default function DataExport() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(isDocumentVisible);
  const [consecutiveFailures, setConsecutiveFailures] = useState(0);
  const consecutiveFailuresRef = useRef(0);

  useEffect(() => {
    const handleVisibility = () => {
      setVisible(isDocumentVisible());
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  const exportQuery = useQuery<DataExportRequest | null, Error>({
    queryKey: queryKeys.dataExport,
    queryFn: async () => {
      const current = queryClient.getQueryData<DataExportRequest | null>(
        queryKeys.dataExport,
      );
      const requestId = isPollingStatus(current?.status)
        ? current?.requestId || undefined
        : undefined;
      try {
        const result = await getDataExportStatus(requestId);
        if (consecutiveFailuresRef.current !== 0) {
          consecutiveFailuresRef.current = 0;
          setConsecutiveFailures(0);
        }
        return result;
      } catch (err) {
        const next = consecutiveFailuresRef.current + 1;
        consecutiveFailuresRef.current = next;
        setConsecutiveFailures(next);
        throw err;
      }
    },
    retry: false,
    staleTime: 0,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: () =>
      consecutiveFailuresRef.current < MAX_POLL_FAILURES,
    refetchInterval: (query) => {
      if (!visible) return false;
      if (consecutiveFailuresRef.current >= MAX_POLL_FAILURES) return false;
      return isPollingStatus(query.state.data?.status)
        ? POLL_INTERVAL_MS
        : false;
    },
  });

  const requestMutation = useMutation({
    mutationFn: (pwd: string) => requestDataExport(pwd),
    onSuccess: (res) => {
      consecutiveFailuresRef.current = 0;
      setConsecutiveFailures(0);
      queryClient.setQueryData(queryKeys.dataExport, res);
      setOpen(false);
      setPassword("");
    },
  });

  const close = () => {
    setOpen(false);
    setPassword("");
    requestMutation.reset();
  };

  const exportInfo = exportQuery.data ?? null;
  const isPendingExport = isPollingStatus(exportInfo?.status);
  const pollingStoppedByError =
    isPendingExport && consecutiveFailures >= MAX_POLL_FAILURES;
  const isPolling = isPendingExport && visible && !pollingStoppedByError;
  const canDownload =
    exportInfo?.status === "ready" && Boolean(exportInfo.downloadUrl);

  const loadError =
    exportQuery.isError && exportQuery.data === undefined
      ? "Failed to load export status"
      : pollingStoppedByError
        ? "Failed to check export status"
        : null;

  const requestError = requestMutation.isError
    ? requestMutation.error instanceof Error
      ? requestMutation.error.message
      : "Failed to request export"
    : null;

  function handleRetry() {
    consecutiveFailuresRef.current = 0;
    setConsecutiveFailures(0);
    void exportQuery.refetch();
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    requestMutation.mutate(password);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-zinc-600 dark:text-zinc-400">
          Request an export of your account data. We&apos;ll notify you when
          it&apos;s ready to download.
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={isPendingExport}
          className="rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          Request export
        </button>
      </div>

      {loadError && (
        <div
          role="alert"
          className="flex items-center gap-3 text-sm text-red-600"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={handleRetry}
            className="rounded border px-3 py-1"
          >
            Retry
          </button>
        </div>
      )}

      <Dialog
        open={open}
        onClose={close}
        title="Request data export"
        description="Re-enter your password to confirm this request."
      >
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label
              className="mb-1 block text-sm font-medium"
              htmlFor="data-export-password"
            >
              Password
            </label>
            <input
              id="data-export-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={requestMutation.isPending}
              className="w-full rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </div>

          <FormError message={requestError} />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={close}
              disabled={requestMutation.isPending}
              className="rounded border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={requestMutation.isPending || password.length === 0}
              className="rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {requestMutation.isPending ? "Requesting..." : "Request export"}
            </button>
          </div>
        </form>
      </Dialog>

      {exportInfo && (
        <div className="space-y-2 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
          <div className="flex items-center justify-between">
            <p className="text-sm">
              <span className="font-medium">Export status:</span>{" "}
              {statusLabel(exportInfo.status)}
            </p>
            {isPolling && (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Checking...
              </p>
            )}
          </div>
          {canDownload && exportInfo.downloadUrl && (
            <a
              href={exportInfo.downloadUrl}
              download
              className="inline-flex items-center justify-center rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              Download
            </a>
          )}
          {exportInfo.status === "expired" && (
            <p className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm dark:border-amber-800 dark:bg-amber-950/40">
              Your export has expired. You can request a new export.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

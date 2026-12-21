import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

const api = vi.hoisted(() => ({ getDataExportStatus: vi.fn(), requestDataExport: vi.fn() }));
vi.mock("@/lib/api/user", () => api);
// Resolve keys against the English catalogue so assertions use real copy.
vi.mock("next-intl", async () => {
  const en = (await import("../../messages/en.json")).default as Record<string, unknown>;
  const t = (ns: string) => (key: string) => {
    const hit = `${ns}.${key}`.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], en);
    return typeof hit === "string" ? hit : key;
  };
  return { useTranslations: t, useLocale: () => "en" };
});
import DataExport from "./data-export";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  api.getDataExportStatus.mockReset();
});

describe("DataExport", () => {
  it("shows a load error with retry", async () => {
    api.getDataExportStatus.mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce(null);
    render(<DataExport />);
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    expect(api.getDataExportStatus).toHaveBeenCalledTimes(2);
  });

  it("polls from requested through to ready, then stops", async () => {
    vi.useFakeTimers();
    api.getDataExportStatus
      .mockResolvedValueOnce({ requestId: "r1", status: "requested" })
      .mockResolvedValueOnce({ requestId: "r1", status: "ready", downloadUrl: "/x.zip" });
    render(<DataExport />);

    // Let the initial status resolve so the polling interval is scheduled.
    await act(async () => {});
    expect(screen.getByText("Requested")).toBeTruthy();

    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(screen.getByText("Ready")).toBeTruthy();
    expect(api.getDataExportStatus).toHaveBeenLastCalledWith("r1");

    // Ready is final: no further polling.
    await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
    expect(api.getDataExportStatus).toHaveBeenCalledTimes(2);
  });
});

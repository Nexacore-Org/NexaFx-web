import { afterEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({
  getDataExportStatus: vi.fn(),
  requestDataExport: vi.fn(),
}));
vi.mock("@/lib/api/user", () => api);

import DataExport from "./data-export";

function renderDataExport() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <DataExport />
    </QueryClientProvider>,
  );
}

function setDocumentVisibility(hidden: boolean) {
  Object.defineProperty(document, "hidden", {
    configurable: true,
    value: hidden,
  });
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: hidden ? "hidden" : "visible",
  });
  document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
}

async function advanceAndFlush(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
    await vi.advanceTimersByTimeAsync(1);
  });
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
  setDocumentVisibility(false);
});

describe("DataExport", () => {
  it("shows a load error with retry", async () => {
    api.getDataExportStatus
      .mockRejectedValueOnce(new Error("x"))
      .mockResolvedValueOnce(null);

    renderDataExport();

    expect(
      await screen.findByText("Failed to load export status"),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(api.getDataExportStatus).toHaveBeenCalledTimes(2);
  });

  it("polls from requested through preparing to ready and stops", async () => {
    vi.useFakeTimers();
    api.getDataExportStatus
      .mockResolvedValueOnce({ requestId: "r1", status: "requested" })
      .mockResolvedValueOnce({ requestId: "r1", status: "preparing" })
      .mockResolvedValueOnce({
        requestId: "r1",
        status: "ready",
        downloadUrl: "/x.zip",
      });

    renderDataExport();
    await advanceAndFlush(0);
    expect(screen.getByText(/Requested/)).toBeTruthy();
    expect(screen.getByText("Checking...")).toBeTruthy();

    await advanceAndFlush(5000);
    expect(api.getDataExportStatus).toHaveBeenLastCalledWith("r1");
    expect(screen.getByText(/Preparing/)).toBeTruthy();
    expect(screen.getByText("Checking...")).toBeTruthy();

    await advanceAndFlush(5000);
    expect(screen.getByText(/Ready/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Download" })).toHaveAttribute(
      "href",
      "/x.zip",
    );
    expect(screen.queryByText("Checking...")).toBeNull();

    await advanceAndFlush(15000);
    expect(api.getDataExportStatus).toHaveBeenCalledTimes(3);
  });

  it("stops polling when status becomes expired", async () => {
    vi.useFakeTimers();
    api.getDataExportStatus
      .mockResolvedValueOnce({ requestId: "r1", status: "preparing" })
      .mockResolvedValueOnce({ requestId: "r1", status: "expired" });

    renderDataExport();
    await advanceAndFlush(0);

    await advanceAndFlush(5000);
    expect(screen.getByText(/Expired/)).toBeTruthy();
    expect(
      screen.getByText(
        "Your export has expired. You can request a new export.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText("Checking...")).toBeNull();

    await advanceAndFlush(15000);
    expect(api.getDataExportStatus).toHaveBeenCalledTimes(2);
  });

  it("stops polling after repeated failures and allows retry", async () => {
    vi.useFakeTimers();
    api.getDataExportStatus
      .mockResolvedValueOnce({ requestId: "r1", status: "requested" })
      .mockRejectedValueOnce(new Error("fail-1"))
      .mockRejectedValueOnce(new Error("fail-2"))
      .mockRejectedValueOnce(new Error("fail-3"))
      .mockResolvedValueOnce({
        requestId: "r1",
        status: "ready",
        downloadUrl: "/r1.zip",
      });

    renderDataExport();
    await advanceAndFlush(0);
    expect(screen.getByText("Checking...")).toBeTruthy();

    // Failures 1 & 2 keep polling; failure 3 stops polling and shows retry.
    await advanceAndFlush(5000);
    expect(screen.queryByRole("alert")).toBeNull();

    await advanceAndFlush(5000);
    expect(screen.queryByRole("alert")).toBeNull();

    await advanceAndFlush(5000);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Failed to check export status",
    );
    expect(screen.queryByText("Checking...")).toBeNull();

    // Ensure polling has truly stopped.
    await advanceAndFlush(20000);
    expect(api.getDataExportStatus).toHaveBeenCalledTimes(4);

    // Clicking Retry recovers and completes.
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await advanceAndFlush(0);
    expect(api.getDataExportStatus).toHaveBeenCalledTimes(5);
    expect(screen.getByText(/Ready/)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("resets failure count when a poll succeeds after transient errors", async () => {
    vi.useFakeTimers();
    api.getDataExportStatus
      .mockResolvedValueOnce({ requestId: "r1", status: "requested" })
      .mockRejectedValueOnce(new Error("transient-1"))
      .mockRejectedValueOnce(new Error("transient-2"))
      .mockResolvedValueOnce({ requestId: "r1", status: "preparing" })
      .mockRejectedValueOnce(new Error("transient-3"))
      .mockResolvedValueOnce({
        requestId: "r1",
        status: "ready",
        downloadUrl: "/r1.zip",
      });

    renderDataExport();
    await advanceAndFlush(0);

    for (let i = 0; i < 5; i++) {
      await advanceAndFlush(5000);
    }

    expect(screen.getByText(/Ready/)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("pauses polling in background tabs and resumes when visible", async () => {
    vi.useFakeTimers();
    api.getDataExportStatus
      .mockResolvedValueOnce({ requestId: "r1", status: "requested" })
      .mockResolvedValueOnce({ requestId: "r1", status: "preparing" })
      .mockResolvedValueOnce({
        requestId: "r1",
        status: "ready",
        downloadUrl: "/x.zip",
      });

    renderDataExport();
    await advanceAndFlush(0);
    expect(api.getDataExportStatus).toHaveBeenCalledTimes(1);

    await act(async () => {
      setDocumentVisibility(true);
    });
    expect(screen.queryByText("Checking...")).toBeNull();

    await advanceAndFlush(15000);
    expect(api.getDataExportStatus).toHaveBeenCalledTimes(1);

    await act(async () => {
      setDocumentVisibility(false);
    });
    await advanceAndFlush(1);
    expect(api.getDataExportStatus).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/Preparing/)).toBeTruthy();
    expect(screen.getByText("Checking...")).toBeTruthy();

    await advanceAndFlush(5000);
    expect(api.getDataExportStatus).toHaveBeenCalledTimes(3);
    expect(screen.getByText(/Ready/)).toBeTruthy();
  });

  it("shows request error inside the dialog without crashing", async () => {
    api.getDataExportStatus.mockResolvedValueOnce(null);
    api.requestDataExport.mockRejectedValueOnce(new Error("Invalid password"));

    const { container } = renderDataExport();
    fireEvent.click(
      await screen.findByRole("button", { name: "Request export" }),
    );
    fireEvent.change(
      container.ownerDocument.querySelector("#data-export-password")!,
      { target: { value: "wrong" } },
    );
    fireEvent.submit(container.ownerDocument.querySelector("form")!);

    expect(await screen.findByText("Invalid password")).toBeTruthy();
  });

  it("starts polling after requesting a new export", async () => {
    vi.useFakeTimers();
    api.getDataExportStatus.mockResolvedValueOnce(null).mockResolvedValueOnce({
      requestId: "r2",
      status: "ready",
      downloadUrl: "/r2.zip",
    });
    api.requestDataExport.mockResolvedValueOnce({
      requestId: "r2",
      status: "requested",
    });

    const { container } = renderDataExport();
    await advanceAndFlush(0);

    fireEvent.click(screen.getByRole("button", { name: "Request export" }));
    fireEvent.change(
      container.ownerDocument.querySelector("#data-export-password")!,
      { target: { value: "secret" } },
    );
    fireEvent.submit(container.ownerDocument.querySelector("form")!);
    await advanceAndFlush(0);

    expect(api.requestDataExport).toHaveBeenCalledWith("secret");
    expect(screen.getByText(/Requested/)).toBeTruthy();

    await advanceAndFlush(5000);
    expect(api.getDataExportStatus).toHaveBeenLastCalledWith("r2");
    expect(screen.getByText(/Ready/)).toBeTruthy();
  });
});

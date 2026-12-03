import { renderHook, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useRemainingMs } from "./use-remaining-ms";

describe("useRemainingMs", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns remaining milliseconds and ticks down every second", () => {
    const expiresAt = "2026-01-01T00:00:05.000Z";
    const { result } = renderHook(() => useRemainingMs(expiresAt));

    expect(result.current).toBe(5000);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current).toBe(4000);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(result.current).toBe(2000);
  });

  it("clamps at 0 once expired and clears interval on unmount", () => {
    const clearSpy = vi.spyOn(globalThis, "clearInterval");
    const expiresAt = "2026-01-01T00:00:01.000Z";
    const { result, unmount } = renderHook(() => useRemainingMs(expiresAt));

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(result.current).toBe(0);

    unmount();
    expect(clearSpy).toHaveBeenCalled();
  });
});

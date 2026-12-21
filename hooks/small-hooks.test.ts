import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useAttemptLimiter } from "./use-attempt-limiter";
import { useRemainingMs } from "./use-remaining-ms";
import { useDebouncedValue } from "./use-debounced-value";
import { usePrefersReducedMotion } from "./use-prefers-reduced-motion";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useAttemptLimiter", () => {
  it("locks after three failures and unlocks after the delay", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useAttemptLimiter());
    act(() => { result.current.increment(); result.current.increment(); result.current.increment(); });
    expect(result.current.isLocked).toBe(true);
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(result.current.isLocked).toBe(false);
    expect(result.current.failedAttempts).toBe(0);
  });
});

describe("useRemainingMs", () => {
  it("counts down and stops at zero", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const { result } = renderHook(() => useRemainingMs("2026-01-01T00:00:02Z"));
    expect(result.current).toBe(2000);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(result.current).toBe(0);
  });
});

describe("useDebouncedValue", () => {
  it("only emits the last value after the delay", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ v }) => useDebouncedValue(v, 300), { initialProps: { v: "a" } });
    rerender({ v: "ab" });
    act(() => { vi.advanceTimersByTime(200); });
    rerender({ v: "abc" });
    act(() => { vi.advanceTimersByTime(200); });
    expect(result.current).toBe("a");
    act(() => { vi.advanceTimersByTime(100); });
    expect(result.current).toBe("abc");
  });
});

describe("usePrefersReducedMotion", () => {
  it("follows media query changes", () => {
    let matches = false;
    const listeners = new Set<() => void>();
    vi.stubGlobal("matchMedia", () => ({
      get matches() { return matches; },
      addEventListener: (_: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
    }));
    const { result } = renderHook(() => usePrefersReducedMotion());
    expect(result.current).toBe(false);
    act(() => { matches = true; listeners.forEach((fn) => fn()); });
    expect(result.current).toBe(true);
  });
});

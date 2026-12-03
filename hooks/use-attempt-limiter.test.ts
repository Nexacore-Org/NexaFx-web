import { renderHook, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useAttemptLimiter } from "./use-attempt-limiter";

describe("useAttemptLimiter", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("initializes unlocked with zero failed attempts", () => {
    const { result } = renderHook(() => useAttemptLimiter());
    expect(result.current.failedAttempts).toBe(0);
    expect(result.current.isLocked).toBe(false);
    expect(result.current.timeRemaining).toBeNull();
  });

  it("returns expected delays from getDelay and falls back to 60000", () => {
    const { result } = renderHook(() => useAttemptLimiter());
    expect(result.current.getDelay(0)).toBe(0);
    expect(result.current.getDelay(1)).toBe(15000);
    expect(result.current.getDelay(2)).toBe(30000);
    expect(result.current.getDelay(3)).toBe(60000);
    expect(result.current.getDelay(10)).toBe(60000);
  });

  it("increments attempts and locks on the 3rd failed attempt", () => {
    const { result } = renderHook(() => useAttemptLimiter());

    act(() => {
      result.current.increment();
    });
    expect(result.current.failedAttempts).toBe(1);
    expect(result.current.isLocked).toBe(false);
    expect(result.current.timeRemaining).toBe(15000);

    act(() => {
      result.current.increment();
    });
    expect(result.current.failedAttempts).toBe(2);
    expect(result.current.isLocked).toBe(false);
    expect(result.current.timeRemaining).toBe(30000);

    act(() => {
      result.current.increment();
    });
    expect(result.current.failedAttempts).toBe(3);
    expect(result.current.isLocked).toBe(true);
    expect(result.current.timeRemaining).toBe(60000);
  });

  it("automatically resets lock and attempt count after cooldown expires", () => {
    const { result } = renderHook(() => useAttemptLimiter());

    act(() => {
      result.current.increment();
      result.current.increment();
      result.current.increment();
    });
    expect(result.current.isLocked).toBe(true);

    act(() => {
      vi.advanceTimersByTime(60000);
    });
    expect(result.current.isLocked).toBe(false);
    expect(result.current.failedAttempts).toBe(0);
    expect(result.current.timeRemaining).toBeNull();
  });

  it("resets manually when reset is called", () => {
    const { result } = renderHook(() => useAttemptLimiter());

    act(() => {
      result.current.increment();
      result.current.increment();
    });
    act(() => {
      result.current.reset();
    });

    expect(result.current.failedAttempts).toBe(0);
    expect(result.current.isLocked).toBe(false);
    expect(result.current.timeRemaining).toBeNull();
  });
});

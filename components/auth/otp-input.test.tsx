import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OtpInput } from "./otp-input";

function Harness({
  onComplete,
  cooldownSeconds,
}: {
  onComplete?: (value: string) => void;
  cooldownSeconds?: number;
}) {
  const [value, setValue] = useState("");
  return (
    <OtpInput
      value={value}
      onChange={setValue}
      onComplete={onComplete}
      cooldownSeconds={cooldownSeconds}
    />
  );
}

function digit(index: number) {
  return screen.getByLabelText(`Digit ${index + 1}`) as HTMLInputElement;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("OtpInput", () => {
  it("types digits across the boxes", () => {
    render(<Harness />);
    fireEvent.change(digit(0), { target: { value: "1" } });
    fireEvent.change(digit(1), { target: { value: "2" } });
    expect(digit(0).value).toBe("1");
    expect(digit(1).value).toBe("2");
  });

  it("spreads a pasted multi-digit value across the boxes", () => {
    render(<Harness />);
    fireEvent.change(digit(0), { target: { value: "123456" } });
    expect(digit(0).value).toBe("1");
    expect(digit(5).value).toBe("6");
  });

  it("fills all boxes on one-time-code autofill", () => {
    const onComplete = vi.fn();
    render(<Harness onComplete={onComplete} />);
    expect(digit(0)).toHaveAttribute("autocomplete", "one-time-code");
    fireEvent.change(digit(0), { target: { value: "654321" } });
    expect(digit(0).value).toBe("6");
    expect(digit(5).value).toBe("1");
    expect(onComplete).toHaveBeenCalledWith("654321");
  });

  it("clears the current box on backspace", () => {
    render(<Harness />);
    fireEvent.change(digit(0), { target: { value: "123456" } });
    fireEvent.keyDown(digit(2), { key: "Backspace" });
    expect(digit(2).value).toBe("");
  });

  it("clears the previous box when backspacing an empty cell", () => {
    render(<Harness />);
    fireEvent.change(digit(0), { target: { value: "123456" } });
    fireEvent.keyDown(digit(2), { key: "Backspace" });
    fireEvent.keyDown(digit(2), { key: "Backspace" });
    expect(digit(1).value).toBe("");
  });

  it("uses the configured cooldown duration", () => {
    vi.useFakeTimers();
    render(<Harness cooldownSeconds={30} />);
    fireEvent.click(screen.getByRole("button", { name: /resend code/i }));
    expect(
      screen.getByRole("button", { name: /resend in 30s/i }),
    ).toBeDisabled();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(
      screen.getByRole("button", { name: /resend in 29s/i }),
    ).toBeDisabled();
  });
});

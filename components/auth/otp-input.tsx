"use client";

import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";

export interface OTPInputProps {
  /** Current OTP value as a digit string. */
  value: string;
  /** Called with the updated digit string whenever a cell changes. */
  onChange: (value: string) => void;
  /** Number of digit cells. Defaults to 6. */
  length?: number;
  disabled?: boolean;
  /** Called once all cells contain a digit. */
  onComplete?: (code: string) => void;
  /** Validation error to announce beneath the inputs. */
  error?: string;
  onResend?: () => void;
  cooldownSeconds?: number;
}

function toDigits(value: string, length: number): string[] {
  const chars = value.replace(/\D/g, "").split("");
  return Array.from({ length }, (_, index) => chars[index] ?? "");
}

export const OTPInput = forwardRef<HTMLDivElement, OTPInputProps>(
  function OTPInput(
    {
      value,
      onChange,
      length = 6,
      disabled = false,
      onComplete,
      error,
      onResend,
      cooldownSeconds = 30,
    },
    ref,
  ) {
    const [digits, setDigits] = useState<string[]>(() =>
      toDigits(value, length),
    );
    const [previousValue, setPreviousValue] = useState(value);
    const [secondsLeft, setSecondsLeft] = useState(0);
    const [announcement, setAnnouncement] = useState("");
    const inputsRef = useRef<Array<HTMLInputElement | null>>([]);

    // Keep local cell positions (including gaps while editing) in sync with
    // controlled value changes from the parent, such as a reset after resend.
    if (value !== previousValue) {
      setPreviousValue(value);
      if (value !== digits.join("")) {
        setDigits(toDigits(value, length));
      }
    }

    useEffect(() => {
      if (secondsLeft <= 0) return;
      const timer = setTimeout(() => {
        setSecondsLeft((prev) => {
          const next = prev - 1;
          if (next === 0) setAnnouncement("You can now resend the code.");
          return next;
        });
      }, 1000);
      return () => clearTimeout(timer);
    }, [secondsLeft]);

    const focusInput = (index: number) => {
      const clamped = Math.max(0, Math.min(index, length - 1));
      inputsRef.current[clamped]?.focus();
    };

    const commit = (next: string[]) => {
      setDigits(next);
      const code = next.join("");
      onChange(code);
      if (next.every((digit) => digit.length === 1)) {
        onComplete?.(code);
      }
    };

    const applyValue = (raw: string, startIndex: number) => {
      const chars = raw.replace(/\D/g, "").split("");
      if (chars.length === 0) return;
      const next = [...digits];
      let cursor = startIndex;
      for (const char of chars) {
        if (cursor >= length) break;
        next[cursor] = char;
        cursor += 1;
      }
      commit(next);
      focusInput(cursor);
    };

    const handleChange = (
      index: number,
      e: ChangeEvent<HTMLInputElement>,
    ) => {
      const nextValue = e.target.value;
      if (nextValue.length > 1) {
        applyValue(nextValue, index);
        return;
      }
      const char = nextValue.replace(/\D/g, "");
      const next = [...digits];
      next[index] = char;
      commit(next);
      if (char) focusInput(index + 1);
    };

    const handleKeyDown = (
      index: number,
      e: KeyboardEvent<HTMLInputElement>,
    ) => {
      if (e.key === "Backspace") {
        if (digits[index]) {
          const next = [...digits];
          next[index] = "";
          commit(next);
        } else if (index > 0) {
          const next = [...digits];
          next[index - 1] = "";
          commit(next);
          focusInput(index - 1);
        }
      } else if (e.key === "ArrowLeft" && index > 0) {
        focusInput(index - 1);
      } else if (e.key === "ArrowRight" && index < length - 1) {
        focusInput(index + 1);
      }
    };

    const handlePaste = (
      index: number,
      e: ClipboardEvent<HTMLInputElement>,
    ) => {
      e.preventDefault();
      applyValue(e.clipboardData.getData("text"), index);
    };

    const handleResend = () => {
      if (secondsLeft > 0 || disabled) return;
      onResend?.();
      setSecondsLeft(cooldownSeconds);
      setAnnouncement(
        `Code resent. You can resend again in ${cooldownSeconds} seconds.`,
      );
    };

    return (
      <div ref={ref}>
        <div role="group" aria-label="One-time code">
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(el) => {
                inputsRef.current[index] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={index === 0 ? "one-time-code" : "off"}
              maxLength={1}
              value={digit}
              disabled={disabled}
              aria-label={`Digit ${index + 1}`}
              aria-invalid={error ? true : undefined}
              onChange={(e) => handleChange(index, e)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              onPaste={(e) => handlePaste(index, e)}
            />
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
        <div aria-live="polite" role="status">
          {announcement}
        </div>
        <button
          type="button"
          onClick={handleResend}
          disabled={disabled || secondsLeft > 0}
        >
          {secondsLeft > 0 ? `Resend in ${secondsLeft}s` : "Resend code"}
        </button>
      </div>
    );
  },
);

export const OtpInput = OTPInput;

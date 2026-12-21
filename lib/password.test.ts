import { describe, expect, it } from "vitest";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  PASSWORD_RULES,
  checkPassword,
  failedPasswordRules,
  isValidPassword,
  scorePassword,
} from "./password";

describe("checkPassword", () => {
  it("passes a password with length, letter and number", () => {
    expect(checkPassword("Password1")).toEqual({
      length: true,
      letter: true,
      number: true,
    });
  });

  it("requires at least MIN_PASSWORD_LENGTH characters", () => {
    const tooShort = "a".repeat(MIN_PASSWORD_LENGTH - 2) + "1";
    const atMin = "a".repeat(MIN_PASSWORD_LENGTH - 1) + "1";
    expect(MIN_PASSWORD_LENGTH).toBe(8);
    expect(checkPassword(atMin).length).toBe(true);
    expect(checkPassword(tooShort).length).toBe(false);
  });

  it("accepts a password at MAX_PASSWORD_LENGTH and rejects one over it", () => {
    const atMax = "a".repeat(MAX_PASSWORD_LENGTH - 1) + "1";
    const overMax = "a".repeat(MAX_PASSWORD_LENGTH) + "1";
    expect(atMax.length).toBe(MAX_PASSWORD_LENGTH);
    expect(checkPassword(atMax).length).toBe(true);
    expect(checkPassword(overMax).length).toBe(false);
  });

  it("requires at least one letter", () => {
    expect(checkPassword("12345678").letter).toBe(false);
    expect(checkPassword("1234abcd").letter).toBe(true);
  });

  it("requires at least one number", () => {
    expect(checkPassword("abcdefgh").number).toBe(false);
    expect(checkPassword("abcd1234").number).toBe(true);
  });

  it("does not accept only-uppercase letters as missing letters", () => {
    expect(checkPassword("ABCDEFGH").letter).toBe(true);
  });
});

describe("failedPasswordRules", () => {
  it("returns every failed rule in PASSWORD_RULES order", () => {
    expect(failedPasswordRules("")).toEqual(
      PASSWORD_RULES.map((rule) => rule.id),
    );
  });

  it("reports only the missing number rule", () => {
    expect(failedPasswordRules("abcdefgh")).toEqual(["number"]);
  });

  it("reports only the missing letter rule", () => {
    expect(failedPasswordRules("12345678")).toEqual(["letter"]);
  });

  it("reports only the length rule", () => {
    expect(failedPasswordRules("a1")).toEqual(["length"]);
    expect(failedPasswordRules("a".repeat(MAX_PASSWORD_LENGTH) + "1")).toEqual([
      "length",
    ]);
  });

  it("returns an empty array for a valid password", () => {
    expect(failedPasswordRules("Password1")).toEqual([]);
  });
});

describe("isValidPassword", () => {
  it("is true when no rules fail", () => {
    expect(isValidPassword("Password1")).toBe(true);
  });

  it("is false when any rule fails", () => {
    expect(isValidPassword("short1")).toBe(false);
    expect(isValidPassword("Password")).toBe(false);
    expect(isValidPassword("12345678")).toBe(false);
    expect(isValidPassword("a".repeat(MAX_PASSWORD_LENGTH) + "1")).toBe(false);
  });
});

describe("scorePassword", () => {
  it("returns empty for an empty password", () => {
    expect(scorePassword("")).toEqual({
      strength: "empty",
      score: 0,
      failedRules: [],
    });
  });

  it("scores weak passwords with multiple failed rules", () => {
    expect(scorePassword("abc")).toEqual({
      strength: "weak",
      score: 1,
      failedRules: ["length", "number"],
    });
  });

  it("caps a password with two failed rules at 1", () => {
    const result = scorePassword("aaaaaaaa");
    expect(result.failedRules).toEqual(["number"]);
    expect(result.strength).toBe("fair");

    const twoFailed = scorePassword("aaaa");
    expect(twoFailed.failedRules).toEqual(["length", "number"]);
    expect(twoFailed.score).toBe(1);
    expect(twoFailed.strength).toBe("weak");
  });

  it("returns strong only when all rules pass and length/special adds a point", () => {
    const withSpecial = scorePassword("Abcdef1!");
    expect(withSpecial.failedRules).toEqual([]);
    expect(withSpecial.score).toBe(4);
    expect(withSpecial.strength).toBe("strong");

    const withLength = scorePassword("abcdefghij1k");
    expect(withLength.failedRules).toEqual([]);
    expect(withLength.score).toBe(4);
    expect(withLength.strength).toBe("strong");
  });

  it("caps the score at 4", () => {
    const result = scorePassword("Abcdefghijklmnop1!");
    expect(result.score).toBe(4);
    expect(result.strength).toBe("strong");
  });

  it("never marks a long password missing a number as strong", () => {
    const plainLong = scorePassword("a".repeat(20));
    expect(plainLong.failedRules).toEqual(["number"]);
    expect(plainLong.score).toBe(2);
    expect(plainLong.strength).toBe("fair");

    const specialLong = scorePassword("a".repeat(20) + "!");
    expect(specialLong.failedRules).toEqual(["number"]);
    expect(specialLong.score).toBe(2);
    expect(specialLong.strength).toBe("fair");
  });

  it("never marks an over-max password as strong", () => {
    const result = scorePassword("A".repeat(MAX_PASSWORD_LENGTH) + "1!");
    expect(result.failedRules).toEqual(["length"]);
    expect(result.score).toBe(2);
    expect(result.strength).toBe("fair");
  });

  it("returns failedRules matching failedPasswordRules for non-empty input", () => {
    for (const password of ["abc", "abcdefgh", "12345678", "Password1"]) {
      expect(scorePassword(password).failedRules).toEqual(
        failedPasswordRules(password),
      );
    }
  });
});

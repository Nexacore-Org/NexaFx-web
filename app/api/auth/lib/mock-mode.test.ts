// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as login } from "@/app/api/auth/login/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as verifyOtp } from "@/app/api/auth/verify-otp/route";
import { POST as convertConfirm } from "@/app/api/convert/confirm/route";
import { POST as convertQuote } from "@/app/api/convert/quote/route";

import { isMockMode } from "./mock-mode";

vi.mock("@/app/api/auth/lib/session", () => ({
  getSessionCookie: vi.fn(),
  setSessionCookie: vi.fn(),
}));

const request = () =>
  new Request("http://localhost/api", {
    method: "POST",
    body: JSON.stringify({
      email: "user@example.com",
      password: "x",
      code: "123456",
    }),
  });

describe("production without E2E_MOCK", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("E2E_MOCK", undefined);
    vi.stubEnv("AUTH_API_URL", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("disables mock mode", () => {
    expect(isMockMode()).toBe(false);
  });

  it.each([
    ["signup", signup, 404],
    ["verify-otp", verifyOtp, 404],
    ["convert confirm", convertConfirm, 404],
    ["convert quote", convertQuote, 404],
    ["login", login, 503],
  ])("%s cannot reach its stub", async (_name, post, status) => {
    expect((await post(request())).status).toBe(status);
  });
});

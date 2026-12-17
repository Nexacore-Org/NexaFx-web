import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import LoginPage from "../app/(auth)/login/page";

const replace = vi.fn();
let query = "";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => new URLSearchParams(query),
}));

afterEach(() => {
  cleanup();
  replace.mockReset();
  vi.unstubAllGlobals();
});

describe("LoginPage redirect", () => {
  it.each([
    ["?next=/transactions", "/transactions"],
    ["?next=//evil.com", "/dashboard"],
    ["", "/dashboard"],
  ])("with %j lands on %s", async (search, target) => {
    query = search;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ ok: true })),
    );
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.type(screen.getByLabelText("Email"), "user@example.com");
    await user.type(screen.getByLabelText("Password"), "secret");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(replace).toHaveBeenCalledWith(target);
  });
});

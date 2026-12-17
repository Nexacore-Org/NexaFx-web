import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProfileForm } from "@/components/profile/profile-form";
import type { User } from "@/types/user";

const updateProfileMock = vi.fn();
const notifyMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("@/hooks/use-update-profile", () => ({
  useUpdateProfile: () => ({ mutate: updateProfileMock, isPending: false }),
}));
vi.mock("@/lib/notify", () => ({ notify: notifyMock }));

const profile: User = { id: "u1", email: "ada@example.com", firstName: "Ada", lastName: "Lovelace" };

describe("ProfileForm", () => {
  beforeEach(() => {
    updateProfileMock.mockReset();
    notifyMock.success.mockReset();
    notifyMock.error.mockReset();
  });

  it("shows a validation error when the first name is empty", async () => {
    const user = userEvent.setup();
    render(<ProfileForm user={profile} />);
    await user.clear(screen.getByLabelText("First name"));
    await user.click(screen.getByRole("button", { name: /save changes/i }));
    expect(await screen.findByText("First name is required.")).toBeInTheDocument();
    expect(updateProfileMock).not.toHaveBeenCalled();
  });

  it("submits the trimmed names and reports success", async () => {
    updateProfileMock.mockImplementation((_vars, opts) => opts.onSuccess());
    const user = userEvent.setup();
    render(<ProfileForm user={profile} />);
    const first = screen.getByLabelText("First name");
    await user.clear(first);
    await user.type(first, " Grace ");
    await user.click(screen.getByRole("button", { name: /save changes/i }));
    await waitFor(() =>
      expect(updateProfileMock).toHaveBeenCalledWith({ firstName: "Grace", lastName: "Lovelace" }, expect.anything()),
    );
    expect(notifyMock.success).toHaveBeenCalledWith("Profile updated");
  });

  it("reports a failed save", async () => {
    updateProfileMock.mockImplementation((_vars, opts) => opts.onError());
    const user = userEvent.setup();
    render(<ProfileForm user={profile} />);
    await user.click(screen.getByRole("button", { name: /save changes/i }));
    await waitFor(() => expect(notifyMock.error).toHaveBeenCalled());
  });
});

import { beforeEach, expect, it, vi } from "vitest";
const auth = vi.hoisted(() => ({ signInWithOtp: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));
import { sendEmailSignIn } from "./email-signin";
beforeEach(() => vi.resetAllMocks());
it("sends a link to the existing email account without creating a new account", async () => {
  auth.signInWithOtp.mockResolvedValue({ error: null });
  await sendEmailSignIn(" COACH@example.com ", "https://coach.example.com");
  expect(auth.signInWithOtp).toHaveBeenCalledWith({ email: "coach@example.com", options: { shouldCreateUser: false, emailRedirectTo: "https://coach.example.com/auth" } });
});
it("does not send to an invalid email", async () => {
  await expect(sendEmailSignIn("coach", "https://coach.example.com")).rejects.toThrow("email address");
  expect(auth.signInWithOtp).not.toHaveBeenCalled();
});
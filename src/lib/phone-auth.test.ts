import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ getUser: vi.fn(), updateUser: vi.fn(), signInWithOtp: vi.fn(), verifyOtp: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));
import { phoneForAuth, sendPhoneLink, sendPhoneSignIn, verifyPhoneCode } from "./phone-auth";

beforeEach(() => vi.resetAllMocks());
describe("Phone access to the existing email account", () => {
  it("uses India's country code for the requested phone", () => {
    expect(phoneForAuth("9265883480")).toBe("+919265883480");
    expect(phoneForAuth("+91 92658 83480")).toBe("+919265883480");
  });
  it("does not create another account during phone sign-in", async () => {
    auth.signInWithOtp.mockResolvedValue({ error: null });
    await sendPhoneSignIn("9265883480");
    expect(auth.signInWithOtp).toHaveBeenCalledWith({ phone: "+919265883480", options: { shouldCreateUser: false } });
  });
  it("links the phone to the signed-in email account", async () => {
    auth.getUser.mockResolvedValue({ data: { user: { id: "existing-email-user" } }, error: null });
    auth.updateUser.mockResolvedValue({ error: null });
    expect(await sendPhoneLink("9265883480")).toEqual({ phone: "+919265883480", userId: "existing-email-user" });
    expect(auth.updateUser).toHaveBeenCalledWith({ phone: "+919265883480" });
  });
  it("requires sign-in before linking", async () => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(sendPhoneLink("9265883480")).rejects.toThrow("Sign in");
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
  it("verifies a phone change without replacing the account", async () => {
    auth.verifyOtp.mockResolvedValue({ data: { user: { id: "existing-email-user" } }, error: null });
    await verifyPhoneCode("+919265883480", "123456", "existing-email-user");
    expect(auth.verifyOtp).toHaveBeenCalledWith({ phone: "+919265883480", token: "123456", type: "phone_change" });
    auth.verifyOtp.mockResolvedValue({ data: { user: { id: "another-user" } }, error: null });
    await expect(verifyPhoneCode("+919265883480", "123456", "existing-email-user")).rejects.toThrow("this account");
  });
});
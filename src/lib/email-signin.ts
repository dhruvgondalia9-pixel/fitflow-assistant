import { supabase } from "@/integrations/supabase/client";

export async function sendEmailSignIn(email: string, origin: string) {
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new Error("Enter your account's email address.");
  const { error } = await supabase.auth.signInWithOtp({
    email: normalized,
    options: { shouldCreateUser: false, emailRedirectTo: `${new URL(origin).origin}/auth` },
  });
  if (error) {
    if (/signups not allowed|user.*not found/i.test(error.message)) throw new Error("Use the same email you use with Google for your Coach Desk account.");
    throw error;
  }
  return normalized;
}
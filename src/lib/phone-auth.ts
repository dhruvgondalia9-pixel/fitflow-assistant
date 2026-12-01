import { supabase } from "@/integrations/supabase/client";

export function phoneForAuth(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const international = digits.length === 10 ? `91${digits}` : digits;
  if (!/^[1-9]\d{10,14}$/.test(international)) throw new Error("Enter a valid phone number with country code.");
  return `+${international}`;
}

export async function sendPhoneSignIn(raw: string) {
  const phone = phoneForAuth(raw);
  const { error } = await supabase.auth.signInWithOtp({ phone, options: { shouldCreateUser: false } });
  if (error) throw error;
  return phone;
}

export async function sendPhoneLink(raw: string) {
  const { data, error: userError } = await supabase.auth.getUser();
  if (userError || !data.user) throw new Error("Sign in with your existing email account first.");
  const phone = phoneForAuth(raw);
  const { error } = await supabase.auth.updateUser({ phone });
  if (error) throw error;
  return { phone, userId: data.user.id };
}

export async function verifyPhoneCode(phone: string, token: string, userId?: string) {
  const { data, error } = await supabase.auth.verifyOtp({ phone, token: token.trim(), type: userId ? "phone_change" : "sms" });
  if (error) throw error;
  if (!data.user || (userId && data.user.id !== userId)) throw new Error("Phone verification could not be confirmed for this account.");
  return data.user;
}

export function phoneAuthError(error: unknown): string {
  const message = error instanceof Error ? error.message : "Could not complete phone verification. Please try again.";
  if (/phone.*(disabled|not enabled)|unsupported.*phone|sms provider|missing Twilio/i.test(message)) {
    return "SMS delivery is not configured. Use Google or email sign-in for now. To enable phone codes, configure the SMS provider in More → Users → Auth settings → Phone.";
  }
  if (/signups not allowed|user.*not found/i.test(message)) return "This phone is not linked yet. Sign in with Google, then link it in Settings → Phone sign-in.";
  return message;
}
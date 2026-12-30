/** Aturan isian akun dan pemetaan error login. Hasilnya kunci pesan di components/auth/text.ts. */
export type AuthMessage =
  | "required" | "name" | "email" | "password" | "passwordLong" | "confirm" | "terms"
  | "exists" | "wrong" | "inactive" | "samePassword" | "wrongCurrent" | "rateLimited" | "link" | "noEmail" | "server";

const CONTROL = /\p{Cc}/u;

export function nameRule(value: string): AuthMessage | null {
  const name = value.trim();
  if (!name) return "required";
  const length = [...name].length;
  return length < 2 || length > 60 || CONTROL.test(name) ? "name" : null;
}

export function emailRule(value: string): AuthMessage | null {
  const email = value.trim();
  if (!email) return "required";
  return email.length > 190 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? "email" : null;
}

/** Sama dengan "Password requirements" di Supabase. Simbol di luar daftar ini tidak dihitung di sana. */
const REQUIRED = [/[a-z]/, /[A-Z]/, /\d/, /[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/];

export function newPasswordRule(value: string): AuthMessage | null {
  if (!value) return "required";
  if (new TextEncoder().encode(value).length > 72) return "passwordLong";
  return value.length < 8 || CONTROL.test(value) || !REQUIRED.every((rule) => rule.test(value)) ? "password" : null;
}

/** 0 dan 1 berarti belum memenuhi syarat. Setelah itu yang menentukan panjangnya. */
export function passwordScore(value: string): number {
  if (newPasswordRule(value)) return value.length < 8 ? 0 : 1;
  return value.length >= 14 ? 4 : value.length >= 11 ? 3 : 2;
}

export function authMessage(error: { code?: string; status?: number }): AuthMessage {
  if (error.status === 429) return "rateLimited";
  switch (error.code) {
    case "invalid_credentials": return "wrong";
    case "email_not_confirmed": return "inactive";
    case "user_already_exists":
    case "email_exists": return "exists";
    case "weak_password": return "password";
    case "same_password": return "samePassword";
    case "current_password_required":
    case "current_password_invalid": return "wrongCurrent";
    case "email_address_not_authorized":
    case "email_provider_disabled":
    case "signup_disabled": return "noEmail";
    case "email_address_invalid":
    case "validation_failed": return "email";
    default: return "server";
  }
}

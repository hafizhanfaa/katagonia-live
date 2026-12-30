import { unstable_rethrow } from "next/navigation";
import type { FormState } from "@/app/(panel)/actions";
import { isOffline } from "./errors";
import { logError } from "./log-error";
import type { Text } from "./ui";

type Action = (state: FormState, form: FormData) => Promise<FormState>;

/** Kiriman yang gagal menjadi pesan di formulir. Tanpa ini halamannya diganti halaman galat dan isiannya hilang. */
export const guarded = (action: Action, t: Text): Action => async (state, form) => {
  try {
    return await action(state, form);
  } catch (e) {
    unstable_rethrow(e); // perpindahan halaman juga lewat jalur ini
    logError("form_failed", e);
    return { error: isOffline(e) ? t.error.offline : t.error.server };
  }
};

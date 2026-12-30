import { logDetail } from "./log-code";
import { viewerClient } from "./supabase/viewer";

/** Catatan dari orang yang tidak login: penonton (dengan kode acaranya) dan halaman daftar atau masuk. */
export function logPublic(code: string, options: { detail?: string; event?: string } = {}) {
  void viewerClient().rpc("write_public_log", { p_code: code, p_detail: options.detail && logDetail(options.detail), p_event_code: options.event }).then(() => {}, () => {});
}

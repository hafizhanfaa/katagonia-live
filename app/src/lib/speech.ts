import "server-only";
import { chooseVoice } from "./engine/choose";

/** Mesin suara untuk acara milik akun ini. */
export const voiceFor = (email: string) => chooseVoice(process.env, email);

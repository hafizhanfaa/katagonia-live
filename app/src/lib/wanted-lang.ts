import type { Lang } from "./types";

export const wantedLang = (value: unknown): Lang | null => (value === "id" || value === "en" ? value : null);

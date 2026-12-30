const known = new Map<string, string>();

/** Nomor acak yang tetap sama di browser ini. */
export function deviceId(key: string): string {
  let id = known.get(key);
  try {
    id ??= localStorage.getItem(key) ?? undefined;
    if (!id) localStorage.setItem(key, (id = crypto.randomUUID()));
  } catch {
    id ??= crypto.randomUUID(); // mode privat tanpa penyimpanan
  }
  known.set(key, id);
  return id;
}

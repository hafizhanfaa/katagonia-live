export const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/;

/** Alamat halaman tanpa id dan kode acara. */
export const pageName = (path: string) => path.replace(UUID, "[id]").replace(/^\/a\/[^/]+/, "/a/[code]");

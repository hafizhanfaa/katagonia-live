// Dipasang sebelum aplikasi dimuat. window.__diam berisi potongan alamat yang permintaannya tidak pernah dijawab.
(() => {
  const real = window.fetch;
  window.__diam = "";
  window.fetch = (url, init) => {
    if (!window.__diam || !String(url?.url ?? url).includes(window.__diam)) return real(url, init);
    return new Promise((_, no) => (init?.signal ?? url.signal)?.addEventListener("abort", () => no(new DOMException("Dibatalkan", "AbortError"))));
  };
  // Permintaan pertama penonton gagal, seperti di jaringan ponsel yang lemah.
  if (location.pathname.startsWith("/a/")) {
    window.__diam = "watch_event";
    setTimeout(() => { window.__diam = ""; }, 500);
    const patched = window.fetch;
    window.fetch = (url, init) => window.__diam && String(url?.url ?? url).includes("watch_event") ? Promise.reject(new TypeError("Failed to fetch")) : patched(url, init);
  }
  // Izin mikrofon dijawab terlambat.
  window.__aliran = [];
  const media = navigator.mediaDevices, open = media?.getUserMedia.bind(media);
  if (media) media.getUserMedia = async (want) => {
    await new Promise((r) => setTimeout(r, 1500));
    const stream = await open(want);
    window.__aliran.push(stream);
    return stream;
  };
})();

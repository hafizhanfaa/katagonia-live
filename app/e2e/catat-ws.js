// Mencatat semua WebSocket yang dibuka halaman, supaya tes tahu jalur mana yang dipakai.
window.__ws = [];
window.WebSocket = class extends window.WebSocket {
  constructor(url, protocols) {
    super(url, protocols);
    window.__ws.push(String(url));
  }
};

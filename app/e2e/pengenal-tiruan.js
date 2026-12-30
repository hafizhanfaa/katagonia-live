// Dipasang di browser operator sebelum halaman dibuka: pengenal suara dan MyMemory tiruan.
(() => {
  const SAY = ["selamat pagi bapak dan ibu", "hari ini kita bertemu dokter sari", "beliau membawa surat jalan"];
  const EN = { "Selamat pagi bapak dan ibu": "good morning ladies and gentlemen", "Hari ini kita bertemu dokter sari": "today we meet doctor sari", "Beliau membawa surat jalan": "She brought the &quot;delivery note&quot;" };
  const seen = (window.tiruan = { starts: 0, tracks: [], direct: 0, quota: false, langs: [] });
  let line = 0;
  class Tiruan {
    start(track) {
      seen.starts += 1;
      seen.tracks.push(track ? track.label : "bawaan");
      seen.track = track;
      seen.langs.push(this.lang);
      this.results = [];
      this.word = 0;
      this.timer = setInterval(() => this.tick(), 120);
      setTimeout(() => this.onstart?.(), 30);
    }
    tick() {
      const words = SAY[line % SAY.length].split(" ");
      this.word += 1;
      if (this.results.at(-1)?.isFinal === false) this.results.pop();
      const isFinal = this.word >= words.length;
      this.results.push({ isFinal, 0: { transcript: words.slice(0, this.word).join(" ") } });
      if (isFinal) { this.word = 0; line += 1; }
      this.onresult?.({ results: this.results });
      if (isFinal && line % 4 === 0) this.end(); // browser menutup sesinya sendiri
    }
    end() { clearInterval(this.timer); setTimeout(() => this.onend?.(), 20); }
    stop() { this.end(); }
    abort() { clearInterval(this.timer); }
  }
  delete window.SpeechRecognition;
  Object.defineProperty(window, "SpeechRecognition", { value: Tiruan });
  Object.defineProperty(window, "webkitSpeechRecognition", { value: Tiruan });
  const real = window.fetch;
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : (input.url ?? input), location.href);
    if (url.host !== "api.mymemory.translated.net") return real(input, init);
    seen.direct += 1;
    const q = url.searchParams.get("q");
    // Jawaban sengaja tidak berurutan.
    await new Promise((r) => setTimeout(r, seen.direct % 2 ? 1500 : 50));
    const text = seen.quota ? "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY." : (EN[q] ?? "?");
    return Response.json({ responseStatus: seen.quota ? 429 : 200, responseData: { translatedText: text } });
  };
})();

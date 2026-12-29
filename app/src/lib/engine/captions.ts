import type { Caption } from "./types";

/** Potongan kata dari mesin suara. `final` berarti tidak akan berubah lagi. */
export type Token = {
  text: string;
  is_final: boolean;
  start_ms?: number;
  end_ms?: number;
  translation_status?: "none" | "original" | "translation";
};
export type Finished = { caption: Caption; durationMs: number };

/** Di atas ini kalimat disimpan walau jumlah kalimat terjemahannya belum sama. */
const LONG = 300;
/** Di atas ini teks dipotong walau tidak ada tanda baca. Database menerima paling banyak 2000. */
const TOO_LONG = 800;

const ENDING = /[.!?…]+["'”’)\]]*(?=\s|$)/g;
/** Titik yang bukan akhir kalimat: gelar, singkatan, inisial, dan angka yang mungkin masih berlanjut. */
const NOT_ENDING = /(?:^|[\s("“])(?:dr|drs|dra|prof|ir|hj?|bpk|sdr|yth|jl|no|tn|ny|mr|mrs|ms|st|[a-z])\.$/i;

/**
 * Posisi akhir setiap kalimat yang sudah lengkap. Dengan `open`, tanda baca di ujung teks belum
 * dihitung, karena "Rp 1." bisa berlanjut menjadi "Rp 1.000" dan "katagonia." menjadi "katagonia.com".
 */
function endings(text: string, open = false): number[] {
  const found: number[] = [];
  for (const match of text.matchAll(ENDING)) {
    const end = match.index + match[0].length;
    if (NOT_ENDING.test(text.slice(0, end))) continue;
    if (open && end === text.length) continue;
    found.push(end);
  }
  return found;
}

/**
 * Menyusun aliran kata dari mesin suara menjadi pasangan kalimat asli dan terjemahan.
 *
 * Terjemahan selalu datang belakangan dan tidak berpasangan kata demi kata. Karena itu kalimat
 * baru disimpan saat jumlah kalimat asli dan terjemahannya sama, atau saat pembicara berhenti.
 */
export class CaptionAssembler {
  private fixed = { source: "", target: "" };
  private draft = { source: "", target: "" };
  /** Ucapan yang sudah selesai, tetapi terjemahannya masih ditunggu. */
  private held: { source: string; durationMs: number } | null = null;
  private from: number | undefined;
  private until = 0;

  constructor(private readonly translated: boolean) {}

  get waiting() {
    return this.held !== null;
  }

  /** Teks yang sedang tampil dan masih bisa berubah. */
  get current(): Caption | null {
    const source = `${this.held?.source ?? ""}${this.fixed.source}${this.draft.source}`.trim();
    const target = `${this.fixed.target}${this.draft.target}`.trim();
    if (!source && !target) return null;
    return { source, target: this.translated ? target : null };
  }

  add(tokens: Token[]): Finished[] {
    this.draft = { source: "", target: "" };
    for (const t of tokens) {
      const into = t.is_final ? this.fixed : this.draft;
      if (t.translation_status === "translation") {
        into.target += t.text;
        continue;
      }
      into.source += t.text;
      // Ucapan yang memang sudah dalam bahasa tujuan tidak diterjemahkan lagi oleh mesin.
      if (this.translated && t.translation_status === "none") into.target += t.text;
      if (t.is_final) {
        this.from ??= t.start_ms;
        this.until = t.end_ms ?? this.until;
      }
    }
    return [...this.settle(), ...this.cut()];
  }

  /** Pembicara berhenti sejenak. Semua kata sebelumnya sudah pasti. */
  pause(): Finished[] {
    const done = this.release();
    if (!this.fixed.source.trim()) return done;
    this.held = { source: this.fixed.source, durationMs: this.duration() };
    this.fixed.source = "";
    return [...done, ...this.settle()];
  }

  /** Terjemahan yang ditunggu tidak kunjung lengkap. Simpan apa adanya. */
  release(): Finished[] {
    if (!this.held) return [];
    const { source, durationMs } = this.held;
    this.held = null;
    const target = this.fixed.target;
    this.fixed.target = "";
    return this.pack(source, target, durationMs);
  }

  /** Sambungan selesai atau putus. Yang sempat tampil ikut disimpan. */
  flush(): Finished[] {
    this.fixed.source += this.draft.source;
    this.fixed.target += this.draft.target;
    this.draft = { source: "", target: "" };
    const done = this.fixed.source.trim() && this.held ? this.release() : [];
    const source = `${this.held?.source ?? ""}${this.fixed.source}`;
    const durationMs = this.held?.durationMs ?? this.duration();
    const target = this.fixed.target;
    this.held = null;
    this.fixed = { source: "", target: "" };
    this.from = undefined;
    return [...done, ...this.pack(source, target, durationMs)];
  }

  private settle(): Finished[] {
    if (!this.held) return [];
    if (this.translated) {
      const wanted = endings(this.held.source).length;
      if (!this.fixed.target.trim() || endings(this.fixed.target).length < wanted) return [];
    }
    return this.release();
  }

  private cut(): Finished[] {
    if (this.held) return [];
    const source = endings(this.fixed.source, true);
    const target = this.translated ? endings(this.fixed.target) : source;
    const matched = !this.translated || endings(this.fixed.source).length === target.length;
    const count = Math.min(source.length, target.length);
    if (count && (matched || this.fixed.source.length > LONG)) {
      return this.take(source[count - 1], this.translated ? target[count - 1] : 0);
    }
    if (this.fixed.source.length > TOO_LONG) {
      const space = this.fixed.source.lastIndexOf(" ");
      return this.take(space > 0 ? space : this.fixed.source.length, this.fixed.target.length);
    }
    return [];
  }

  private take(sourceEnd: number, targetEnd: number): Finished[] {
    const source = this.fixed.source.slice(0, sourceEnd);
    const target = this.fixed.target.slice(0, targetEnd);
    this.fixed.source = this.fixed.source.slice(sourceEnd);
    this.fixed.target = this.fixed.target.slice(targetEnd);
    return this.pack(source, target, this.duration());
  }

  private duration() {
    const ms = this.from === undefined ? 0 : Math.max(0, this.until - this.from);
    this.from = undefined;
    return ms;
  }

  private pack(source: string, target: string, durationMs: number): Finished[] {
    if (!source.trim()) return [];
    return [{
      caption: { source: source.trim().slice(0, 2000), target: this.translated ? target.trim().slice(0, 3000) || null : null },
      durationMs,
    }];
  }
}

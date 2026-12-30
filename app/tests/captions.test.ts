import { describe, expect, it } from "vitest";
import { CaptionAssembler, type Finished, type Token } from "@/lib/engine/soniox/captions";
import { chooseVoice } from "@/lib/engine/choose";
import { sessionConfig } from "@/lib/engine/soniox/session";

let clock = 0;
/** Kata asli yang sudah pasti, 100 milidetik per kata. */
const say = (text: string): Token[] => text.split(/(?=\s)/).map((w) => ({ text: w, is_final: true, start_ms: clock, end_ms: (clock += 100), translation_status: "original" }));
const translate = (text: string): Token[] => text.split(/(?=\s)/).map((w) => ({ text: w, is_final: true, translation_status: "translation" }));
const same = (text: string): Token[] => [{ text, is_final: true, start_ms: clock, end_ms: (clock += 100), translation_status: "none" }];
const draft = (text: string, translation = false): Token => ({ text, is_final: false, translation_status: translation ? "translation" : "original" });
const pairs = (done: Finished[]) => done.map((d) => [d.caption.source, d.caption.target]);

describe("penyusun kalimat", () => {
  it("menampilkan kata sementara tanpa menggandakannya", () => {
    const a = new CaptionAssembler(true);
    a.add([draft("Selamat"), draft(" pagu")]);
    expect(a.current).toEqual({ source: "Selamat pagu", target: "" });
    a.add([...say("Selamat"), draft(" pagi"), draft("Good", true)]);
    expect(a.current).toEqual({ source: "Selamat pagi", target: "Good" });
  });

  it("menyimpan kalimat saat pidato mengalir tanpa jeda", () => {
    const a = new CaptionAssembler(true);
    expect(a.add(say("Selamat pagi."))).toEqual([]);
    expect(pairs(a.add([...translate("Good morning."), ...say(" Terima kasih")]))).toEqual([["Selamat pagi.", "Good morning."]]);
    expect(a.current).toEqual({ source: "Terima kasih", target: "" });
    a.add([...say(" sudah hadir."), ...translate(" Thank you for coming.")]);
    expect(a.pause()).toEqual([]);
    expect(pairs(a.release())).toEqual([["Terima kasih sudah hadir.", "Thank you for coming."]]);
    expect(a.current).toBeNull();
  });

  it("tidak memasangkan dua kalimat asli dengan satu kalimat terjemahan", () => {
    const a = new CaptionAssembler(true);
    a.add(say("Kita mulai. Silakan duduk."));
    expect(a.add(translate("Let us begin, please sit."))).toEqual([]);
    expect(pairs(a.pause())).toEqual([]);
    expect(a.waiting).toBe(true);
    expect(pairs(a.release())).toEqual([["Kita mulai. Silakan duduk.", "Let us begin, please sit."]]);
  });

  it("menunggu terjemahan yang datang setelah jeda, juga kalau pembicara sudah lanjut", () => {
    const a = new CaptionAssembler(true);
    a.add(say("Selamat siang."));
    expect(a.pause()).toEqual([]);
    expect(a.add([...say(" Baik,"), ...translate("Good afternoon.")])).toEqual([]);
    expect(pairs(a.release())).toEqual([["Selamat siang.", "Good afternoon."]]);
    expect(a.current).toEqual({ source: "Baik,", target: "" });
    expect(a.release()).toEqual([]);
  });

  it("menggabungkan ucapan kalau pembicara berhenti lagi sebelum terjemahannya datang", () => {
    const a = new CaptionAssembler(true);
    a.add(say("Baik."));
    a.pause();
    a.add(say(" Kita mulai."));
    expect(a.pause()).toEqual([]);
    a.add(translate("All right, let us begin."));
    expect(pairs(a.release())).toEqual([["Baik. Kita mulai.", "All right, let us begin."]]);
  });

  it("menyalin ucapan yang sudah dalam bahasa tujuan ke kolom terjemahan", () => {
    const a = new CaptionAssembler(true);
    a.add([...say("Seperti kata pepatah,"), ...translate("As the saying goes,"), ...same(" practice makes perfect.")]);
    a.pause();
    expect(pairs(a.release())).toEqual([["Seperti kata pepatah, practice makes perfect.", "As the saying goes, practice makes perfect."]]);
  });

  it("tidak memotong di gelar, inisial, dan angka", () => {
    const a = new CaptionAssembler(false);
    expect(a.add(say("Hadir Bpk. Budi, Dr. Sari, dan B. J. Rahman dengan dana Rp 1."))).toEqual([]);
    expect(a.add([{ text: "000", is_final: true, translation_status: "original" }])).toEqual([]);
    expect(pairs(a.add(say(" per orang. Lalu")))).toEqual([["Hadir Bpk. Budi, Dr. Sari, dan B. J. Rahman dengan dana Rp 1.000 per orang.", null]]);
  });

  it("tetap memotong teks sangat panjang tanpa tanda baca, di antara kata", () => {
    const a = new CaptionAssembler(false);
    const done: Finished[] = [];
    for (let i = 0; i < 400; i++) done.push(...a.add(say(" kata")));
    done.push(...a.flush());
    expect(done.every((d) => d.caption.source.length <= 810 && !/\bkat?a?$/.test(d.caption.source.replace(/kata$/, "")))).toBe(true);
    expect(done.map((d) => d.caption.source).join(" ").split(" ")).toHaveLength(400);
  });

  it("menyimpan yang sempat tampil saat sambungan putus di tengah kalimat", () => {
    const a = new CaptionAssembler(true);
    a.add(say("Selesai."));
    a.pause();
    a.add([...say(" Lalu kita"), draft(" lanjut")]);
    expect(pairs(a.flush())).toEqual([["Selesai.", null], ["Lalu kita lanjut", null]]);
    expect(a.flush()).toEqual([]);
    expect(a.current).toBeNull();
  });

  it("mencatat lamanya ucapan", () => {
    const a = new CaptionAssembler(false);
    a.add(say("Satu dua tiga."));
    expect(a.pause()[0].durationMs).toBe(300);
  });
});

describe("izin mesin suara", () => {
  it("memakai Soniox hanya kalau saklar, kunci, dan akunnya cocok", () => {
    const ready = { VOICE_ENGINE: "soniox", SONIOX_API_KEY: "k", SONIOX_ACCOUNTS: "a@b.id, C@d.id" };
    const choose = (change: Record<string, string | undefined>) => chooseVoice({ ...ready, ...change }, "c@D.id");
    expect([choose({}), choose({ VOICE_ENGINE: " Soniox " }), choose({ SONIOX_ACCOUNTS: "*" })]).toEqual(["soniox", "soniox", "soniox"]);
    expect([undefined, "", "gratis"].map((v) => choose({ VOICE_ENGINE: v }))).toEqual(["browser", "browser", "browser"]);
    expect([choose({ SONIOX_API_KEY: "" }), choose({ SONIOX_ACCOUNTS: "" }), choose({ SONIOX_ACCOUNTS: "x@y.id" })]).toEqual(["browser", "browser", "browser"]);
  });

  it("memakai glosarium sesuai arah bahasa dan membatasi panjangnya", () => {
    const event = { id: "x", title: "Pidato", speaker_name: "Sari", source_lang: "en", target_lang: "id" } as const;
    const { translation, context } = sessionConfig({ event, glossary: [{ term_id: "surat jalan", term_en: "delivery note" }] });
    expect(translation).toEqual({ type: "one_way", target_language: "id" });
    expect(context).toMatchObject({ terms: ["Sari", "delivery note"], translation_terms: [{ source: "delivery note", target: "surat jalan" }] });
    const many = sessionConfig({ event: { ...event, target_lang: null }, glossary: Array.from({ length: 300 }, () => ({ term_id: "i".repeat(80), term_en: "e".repeat(80) })) });
    expect(many.translation).toBeUndefined();
    expect(JSON.stringify(many.context).length).toBeLessThan(10_000);
  });
});

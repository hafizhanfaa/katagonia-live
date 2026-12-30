import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, expect, it, vi } from "vitest";
import { SAMPLE_SPEECH } from "@/lib/engine/sample";
import type { EventRow, SegmentRow } from "@/lib/types";

vi.mock("server-only", () => ({}));
const { exportEvent } = await import("@/lib/export");

const dir = process.env.EXPORT_DIR ?? mkdtempSync(path.join(tmpdir(), "katagonia-"));
afterAll(() => { if (!process.env.EXPORT_DIR) rmSync(dir, { recursive: true }); });

const event = {
  title: "Seminar Nasional", source_lang: "id", target_lang: "en", speaker_name: "Budi",
  created_at: "2026-12-29T02:00:00Z", ended_at: "2026-12-29T03:00:00Z", active_seconds: 3600,
} as EventRow;
const segments: SegmentRow[] = Array.from({ length: 60 }, (_, i) => ({
  seq: i + 1, start_ms: i * 4000, end_ms: i * 4000 + 3000, created_at: "",
  source_text: SAMPLE_SPEECH[i % 10].id, target_text: SAMPLE_SPEECH[i % 10].en,
}));

it("PDF berisi tulisan yang benar-benar tergambar, bukan halaman kosong", async () => {
  const file = path.join(dir, "contoh.pdf");
  writeFileSync(file, await exportEvent("pdf", event, segments, "en", "id"));
  const text = execFileSync("pdftotext", ["-layout", file, "-"]).toString();
  expect(text).toContain("Seminar Nasional");
  expect(text.match(/Selamat pagi, Bapak dan Ibu sekalian\./g)).toHaveLength(6);
  // Huruf bisa "terbaca" tetapi tidak tergambar, jadi hitung juga titik gelap di halaman pertama.
  execFileSync("pdftoppm", ["-r", "50", "-gray", "-f", "1", "-l", "1", "-singlefile", file, path.join(dir, "contoh")]);
  const pixels = readFileSync(path.join(dir, "contoh.pgm")).subarray(20);
  expect(pixels.filter((v) => v < 140).length / pixels.length).toBeGreaterThan(0.01);
});

it("berkas Word berisi kedua bahasa", async () => {
  const file = path.join(dir, "contoh.docx");
  writeFileSync(file, await exportEvent("docx", event, segments, "en", "id"));
  const xml = execFileSync("unzip", ["-p", file, "word/document.xml"]).toString();
  expect(xml).toContain(SAMPLE_SPEECH[0].id);
  expect(xml).toContain(SAMPLE_SPEECH[0].en);
});

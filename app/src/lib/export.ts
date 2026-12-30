import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import PDFDocument from "pdfkit";
import { clock, dateText, duration, langPair } from "./format";
import { srt } from "./srt";
import type { EventRow, Lang, SegmentRow } from "./types";
import { UI, type UiLang } from "./ui";

export type Format = "pdf" | "docx" | "srt";
export const FORMATS: Record<Format, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  srt: "application/x-subrip; charset=utf-8",
};

const about = (e: EventRow, ui: UiLang) =>
  [dateText(e.ended_at ?? e.created_at, ui), duration(e.active_seconds, ui), langPair(e.source_lang, e.target_lang, ui), e.speaker_name && UI[ui].transcripts.fileSpeaker(e.speaker_name)]
    .filter(Boolean).join("  |  ");

export async function exportEvent(format: Format, event: EventRow, segments: SegmentRow[], lang: Lang, ui: UiLang): Promise<Uint8Array<ArrayBuffer>> {
  if (format === "srt") return new TextEncoder().encode(srt(segments, lang === event.source_lang));
  return new Uint8Array(await (format === "pdf" ? pdf(event, segments, ui) : word(event, segments, ui)));
}

async function word(event: EventRow, segments: SegmentRow[], ui: UiLang): Promise<Buffer> {
  const header = [UI[ui].transcripts.fileTime, UI[ui].lang[event.source_lang], ...(event.target_lang ? [UI[ui].lang[event.target_lang]] : [])];
  const widths = event.target_lang ? [12, 44, 44] : [12, 88];
  const row = (cells: string[], bold = false) =>
    new TableRow({
      tableHeader: bold,
      children: cells.map((text, i) => new TableCell({
        width: { size: widths[i], type: WidthType.PERCENTAGE },
        margins: { top: 80, bottom: 80, left: 100, right: 100 },
        children: [new Paragraph({ children: [new TextRun({ text, bold })] })],
      })),
    });
  return Packer.toBuffer(new Document({
    title: event.title,
    creator: "Katagonia Live",
    sections: [{
      children: [
        new Paragraph({ text: event.title, heading: HeadingLevel.HEADING_1 }),
        new Paragraph({ text: about(event, ui), spacing: { after: 300 } }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [row(header, true), ...segments.map((s) =>
            row([clock(s.start_ms / 1000), s.source_text, ...(event.target_lang ? [s.target_text ?? ""] : [])]))],
        }),
      ],
    }],
  }));
}

const fontFile = (weight: 400 | 700) =>
  readFile(path.join(process.cwd(), "node_modules/@fontsource/plus-jakarta-sans/files", `plus-jakarta-sans-latin-${weight}-normal.woff`));

async function pdf(event: EventRow, segments: SegmentRow[], ui: UiLang): Promise<Buffer> {
  const [regular, bold] = await Promise.all([fontFile(400), fontFile(700)]);
  const doc = new PDFDocument({ size: "A4", margin: 50, info: { Title: event.title, Creator: "Katagonia Live" } });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  doc.registerFont("isi", regular).registerFont("tebal", bold);

  const left = 50, right = 545, timeWidth = 58, gap = 18, bottom = 790;
  const columns = event.target_lang ? 2 : 1;
  const width = (right - left - timeWidth - gap * (columns - 1)) / columns;
  const x = (i: number) => left + timeWidth + i * (width + gap);

  doc.font("tebal").fontSize(20).fillColor("#283272").text(event.title, left, 50, { width: right - left });
  doc.font("isi").fontSize(9.5).fillColor("#505874").text(about(event, ui), { width: right - left });
  let y = doc.y + 20;

  const header = () => {
    doc.font("tebal").fontSize(9.5).fillColor("#283272");
    doc.text(UI[ui].transcripts.fileTime, left, y);
    doc.text(UI[ui].lang[event.source_lang], x(0), y, { width });
    if (event.target_lang) doc.text(UI[ui].lang[event.target_lang], x(1), y, { width });
    y += 18;
    doc.moveTo(left, y).lineTo(right, y).lineWidth(1).stroke("#283272");
    y += 8;
  };
  header();
  for (const s of segments) {
    const cells = event.target_lang ? [s.source_text, s.target_text ?? ""] : [s.source_text];
    doc.font("isi").fontSize(10.5);
    const height = Math.max(...cells.map((t) => doc.heightOfString(t || " ", { width })));
    if (y + height > bottom) {
      doc.addPage();
      y = 50;
      header();
    }
    doc.font("isi").fontSize(9).fillColor("#505874").text(clock(s.start_ms / 1000), left, y + 1);
    doc.fontSize(10.5).fillColor("#1b2147");
    cells.forEach((t, i) => doc.text(t, x(i), y, { width }));
    y += height + 6;
    doc.moveTo(left, y).lineTo(right, y).lineWidth(0.5).stroke("#dde1ee");
    y += 8;
  }
  doc.end();
  return done;
}

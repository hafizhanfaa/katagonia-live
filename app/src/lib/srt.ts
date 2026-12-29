import { srtTime } from "./format";
import type { SegmentRow } from "./types";

/** Subtitle SRT. Waktu tiap baris dijaga tidak saling menimpa. */
export function srt(segments: SegmentRow[], original: boolean): string {
  let previousEnd = 0;
  return segments
    .map((s) => ({ ...s, text: (original ? s.source_text : (s.target_text ?? "")).trim() }))
    .filter((s) => s.text)
    .map((s, i) => {
      const start = Math.max(s.start_ms, previousEnd);
      const end = Math.max(s.end_ms, start + 500);
      previousEnd = end;
      return `${i + 1}\r\n${srtTime(start)} --> ${srtTime(end)}\r\n${s.text}\r\n`;
    })
    .join("\r\n");
}

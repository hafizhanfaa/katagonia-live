import type { NextRequest } from "next/server";
import { getEvent, getSegments } from "@/lib/data";
import { exportEvent, FORMATS, type Format } from "@/lib/export";
import { getUi } from "@/lib/ui/server";
import { wantedLang } from "@/lib/wanted-lang";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string; format: string }> }) {
  const { id, format } = await params;
  if (!Object.hasOwn(FORMATS, format)) return new Response("Format tidak dikenal.", { status: 404 });
  const event = await getEvent(id);
  if (event.status !== "ended") return new Response("Acara belum selesai.", { status: 409 });
  const lang = wantedLang(request.nextUrl.searchParams.get("bahasa")) ?? event.target_lang ?? event.source_lang;
  const body = await exportEvent(format as Format, event, await getSegments(id), lang, (await getUi()).lang);
  const name = event.title.normalize("NFKD").replace(/[^\w -]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "transkrip";
  return new Response(body, {
    headers: {
      "Content-Type": FORMATS[format as Format],
      "Content-Disposition": `attachment; filename="${name}${format === "srt" ? `-${lang}` : ""}.${format}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

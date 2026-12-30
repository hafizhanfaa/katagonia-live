import { serverClient } from "@/lib/supabase/server";

/** Gambar di laporan. Database hanya memberikannya kepada admin, jadi akun lain mendapat 404. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,15}$/.test(id)) return new Response(null, { status: 404 });
  const { data, error } = await (await serverClient()).from("report_images").select("jpeg").eq("report_id", id).maybeSingle<{ jpeg: string }>();
  if (error) throw error;
  if (!data) return new Response(null, { status: 404 });
  return new Response(Buffer.from(data.jpeg.slice(2), "hex"), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" } }); // "\x" di depan
}

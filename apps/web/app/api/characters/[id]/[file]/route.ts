import { image } from "@/lib/characters.server";

export async function GET(_: Request, { params }: { params: Promise<{ id: string; file: string }> }) {
  const { id, file } = await params;
  const png = await image(id, file);
  if (!png) return new Response("Tidak ditemukan", { status: 404 });
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=31536000, immutable" } });
}

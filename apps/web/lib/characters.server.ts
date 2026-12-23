import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { catalog, type AiCharacter, type ExpressionId } from "./catalog";

// ponytail: disimpan di disk lokal; pindahkan ke Postgres + R2 saat aplikasi di-online-kan
const DATA = path.join(/*turbopackIgnore: true*/ process.cwd(), "data");
const DIR = path.join(DATA, "characters");
const USAGE = path.join(DATA, "image-usage.json");
// Model yang dokumentasinya menyebut dukungan latar transparan secara eksplisit
const MODEL = "gpt-image-2.5-flare";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const FILE = /^(neutral|scared|blank|angry)-\d{13}\.png$/;

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Belum ada autentikasi, jadi hanya browser di komputer ini yang dilayani. Cek host menahan DNS rebinding, cek origin menahan CSRF. */
export function guard(req: Request) {
  const host = req.headers.get("host") ?? "";
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) throw new ApiError(403, "Pembuatan karakter hanya bisa dipakai dari komputer ini");
  if (req.method !== "GET" && req.headers.get("origin") !== `http://${host}`) throw new ApiError(403, "Asal permintaan ditolak");
}

export async function handle(fn: () => Promise<unknown>) {
  try {
    return Response.json(await fn());
  } catch (e) {
    if (e instanceof ApiError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "Terjadi kesalahan di server" }, { status: 500 });
  }
}

const today = () => new Date().toISOString().slice(0, 10);
const limit = () => { const n = Number(process.env.IMAGE_DAILY_LIMIT || 20); return Number.isInteger(n) && n >= 0 ? n : 20; };
function used() {
  if (!existsSync(USAGE)) return 0;
  const u = JSON.parse(readFileSync(USAGE, "utf8"));
  return u.day === today() ? Number(u.count) : 0;
}
// ponytail: baca-tulis sinkron, aman untuk satu proses Node; perlu transaksi database bila lebih dari satu
function spend(delta: 1 | -1) {
  const n = used();
  if (delta > 0 && n >= limit()) throw new ApiError(429, `Jatah ${limit()} gambar hari ini sudah habis. Ubah IMAGE_DAILY_LIMIT bila perlu.`);
  mkdirSync(DATA, { recursive: true });
  writeFileSync(USAGE, JSON.stringify({ day: today(), count: Math.max(0, n + delta) }));
}
export const status = () => ({ ready: !!process.env.OPENAI_API_KEY, remaining: Math.max(0, limit() - used()) });

async function load(id: string): Promise<AiCharacter> {
  if (!UUID.test(id)) throw new ApiError(404, "Karakter tidak ditemukan");
  const dir = path.join(DIR, id);
  try {
    const meta = JSON.parse(await readFile(path.join(dir, "character.json"), "utf8"));
    const images: AiCharacter["images"] = {};
    // Nama berisi waktu pembuatan, jadi setelah diurutkan versi terbaru yang menang
    for (const f of (await readdir(dir)).sort()) if (FILE.test(f)) images[f.split("-")[0] as ExpressionId] = `/api/characters/${id}/${f}`;
    if (!images.neutral) throw new Error("tanpa gambar netral");
    return { ...meta, id, images };
  } catch {
    throw new ApiError(404, "Karakter tidak ditemukan");
  }
}

export async function list() {
  const ids = await readdir(DIR).catch(() => []);
  const found = await Promise.all(ids.map((id) => load(id).catch(() => null)));
  return found.filter((c) => c !== null).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function image(id: string, file: string) {
  if (!UUID.test(id) || !FILE.test(file)) return null;
  return readFile(path.join(DIR, id, file)).catch(() => null);
}

const STYLE = `Flat 2D vector cartoon for an animated story: clean solid shapes, soft two-tone shading, no outlines, no texture, muted night palette.
One original fictional character, not resembling any real person or existing character. Full body from head to feet, standing upright, arms relaxed at the sides, head about one quarter of the total height, body turned slightly to the viewer's right. Nothing cropped, nothing else in the image: no text, no ground, no shadow, no props the description does not mention.`;
const LOOK: Record<ExpressionId, string> = {
  neutral: "calm neutral expression, mouth closed",
  scared: "frightened expression, wide eyes, raised brows, mouth slightly open",
  blank: "empty emotionless stare, unfocused eyes, mouth closed",
  angry: "furious expression, lowered brows, bared teeth",
};

/** Satu gambar berbayar. Tidak pernah diulang otomatis supaya kegagalan tidak menagih dua kali. */
async function draw(prompt: string, reference?: Buffer) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new ApiError(503, "OPENAI_API_KEY belum diisi di apps/web/.env.local");
  const fields = { model: MODEL, prompt, size: "1024x1536", quality: "medium", background: "transparent", output_format: "png" };
  let body: BodyInit, type: Record<string, string> = {};
  if (reference) {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.set(k, v);
    form.set("image[]", new Blob([new Uint8Array(reference)], { type: "image/png" }), "reference.png");
    body = form;
  } else {
    body = JSON.stringify(fields);
    type = { "Content-Type": "application/json" };
  }
  spend(1);
  let res: Response;
  try {
    res = await fetch(`${process.env.OPENAI_BASE_URL || "https://api.openai.com/v1"}/images/${reference ? "edits" : "generations"}`, {
      method: "POST", headers: { Authorization: `Bearer ${key}`, ...type }, body, signal: AbortSignal.timeout(180_000),
    });
  } catch (e) {
    // Jatah tidak dikembalikan: provider mungkin tetap memproses dan menagih
    console.error("OpenAI tidak menjawab", e);
    throw new ApiError(504, "OpenAI tidak menjawab. Cek pemakaian di dashboard sebelum mencoba lagi.");
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    spend(-1);
    console.error("OpenAI menolak", res.status, json?.error?.code, json?.error?.message);
    if (json?.error?.code === "moderation_blocked") throw new ApiError(422, "Deskripsi ditolak filter keamanan OpenAI. Coba kurangi unsur kekerasan atau nama orang.");
    throw new ApiError(502, ({ 401: "OPENAI_API_KEY tidak valid", 403: "Akun OpenAI belum boleh memakai model gambar. Verifikasi organisasi di dashboard OpenAI.", 429: "Saldo OpenAI habis atau permintaan terlalu sering" } as Record<number, string>)[res.status] ?? `OpenAI gagal membuat gambar (${res.status})`);
  }
  const raw = Buffer.from(json?.data?.[0]?.b64_json ?? "", "base64");
  const u = json?.usage, input = u?.input_tokens_details;
  // Tarif per token gpt-image-2.5: gambar keluar $30, gambar masuk $8, teks masuk $5 per 1 juta (dicek 23 Desember 2026)
  const costUsd = u ? ((u.output_tokens ?? 0) * 30 + (input?.image_tokens ?? 0) * 8 + (input?.text_tokens ?? 0) * 5) / 1e6 : null;
  try {
    if ((await sharp(raw).stats()).isOpaque) throw new Error("latar tidak transparan");
    // Dipotong ke tepi tokoh supaya telapak kaki selalu di dasar gambar
    const png = await sharp(raw).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 12 }).png().toBuffer();
    return { png, costUsd };
  } catch (e) {
    console.error("Gambar tidak bisa dipakai", e);
    throw new ApiError(502, "Gambar dari OpenAI tidak bisa dipakai. Biayanya tetap terhitung, silakan coba lagi.");
  }
}

const text = (v: unknown, min: number, max: number, label: string) => {
  const s = typeof v === "string" ? v.trim() : "";
  if (s.length < min || s.length > max) throw new ApiError(400, `${label} harus ${min} sampai ${max} karakter`);
  return s;
};

export async function createCharacter(input: { name?: unknown; description?: unknown } | null) {
  const name = text(input?.name, 1, 40, "Nama"), description = text(input?.description, 10, 600, "Deskripsi");
  const { png, costUsd } = await draw(`${STYLE}\nExpression: ${LOOK.neutral}.\nCharacter description (may be in Indonesian): ${description}`);
  const id = randomUUID(), dir = path.join(DIR, id);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `neutral-${Date.now()}.png`), png);
  await writeFile(path.join(dir, "character.json"), JSON.stringify({ name, description, createdAt: new Date().toISOString() }));
  return { character: await load(id), costUsd, ...status() };
}

export async function createExpression(id: string, expression: unknown) {
  const c = await load(id);
  if (typeof expression !== "string" || expression === "neutral" || !Object.hasOwn(catalog.expressions, expression)) throw new ApiError(400, "Ekspresi tidak dikenal");
  const reference = await readFile(path.join(DIR, id, path.basename(c.images.neutral!)));
  const { png, costUsd } = await draw(`Redraw exactly the same character from the reference image: same face, hair, skin, body, clothes, colors, pose, scale and flat 2D style. Change only the face to: ${LOOK[expression as ExpressionId]}. Full body, transparent background, nothing added.`, reference);
  await writeFile(path.join(DIR, id, `${expression}-${Date.now()}.png`), png);
  return { character: await load(id), costUsd, ...status() };
}

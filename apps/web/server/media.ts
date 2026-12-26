import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import type { Asset } from "@prisma/client";
import { requireCondition } from "./errors.ts";

export function mediaPath(objectKey: string) {
  requireCondition(/^(voice|renders|uploads)\/[a-z0-9_-]+\.[a-z0-9]+$/i.test(objectKey), 404, "ASSET_NOT_FOUND", "Media tidak ditemukan.");
  return path.resolve(process.env.MEDIA_ROOT || "data/media", objectKey);
}

export async function assetResponse(request: Request, asset: Asset, filename?: string) {
  const file = mediaPath(asset.objectKey);
  const info = await stat(file).catch(() => null);
  requireCondition(info && info.isFile() && info.size === asset.bytes, 404, "ASSET_NOT_FOUND", "Media tidak ditemukan.");
  const headers = new Headers({
    "Content-Type": asset.mimeType,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store",
    "Accept-Ranges": "bytes",
  });
  if (filename) headers.set("Content-Disposition", `attachment; filename="${filename}"`);
  let start = 0;
  let end = info.size - 1;
  const range = request.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match && (match[1] || match[2])) {
      if (match[1]) {
        start = Number(match[1]);
        if (match[2]) end = Math.min(end, Number(match[2]));
      } else {
        start = Math.max(0, info.size - Number(match[2]));
      }
    }
    if (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(start) || start > end || start >= info.size) {
      headers.set("Content-Range", `bytes */${info.size}`);
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${info.size}`);
  }
  headers.set("Content-Length", String(end - start + 1));
  const content = request.method === "HEAD" ? null : Readable.toWeb(createReadStream(file, { start, end }));
  return new Response(content as ReadableStream<Uint8Array> | null, { status: range ? 206 : 200, headers });
}

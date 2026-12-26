export class JobFailure extends Error {
  readonly state: "FAILED_RETRYABLE" | "FAILED_FINAL" | "UNKNOWN";
  readonly code: string;
  readonly retryAfterMs?: number;

  constructor(state: JobFailure["state"], code: string, message: string, retryAfterMs?: number) {
    super(message);
    this.state = state;
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
}

/** Network failures after sending a paid request can have an unknown charge. */
export async function requestProvider(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  onRequestId: (id: string) => Promise<void>,
  beforeSubmit: () => Promise<void>,
): Promise<unknown> {
  await beforeSubmit();
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    throw new JobFailure("UNKNOWN", "PROVIDER_STATUS_UNKNOWN", "Respons provider terputus. Periksa riwayat provider sebelum mengirim ulang.");
  }
  const requestId = response.headers.get("x-request-id") ?? response.headers.get("request-id");
  if (requestId && requestId.length <= 200) await onRequestId(requestId);
  if (response.status === 429) {
    const retryAfter = response.headers.get("retry-after");
    const delayMs = retryAfter && (/^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : Date.parse(retryAfter) - Date.now());
    throw new JobFailure("FAILED_RETRYABLE", "PROVIDER_RATE_LIMIT", "Kuota sementara provider tercapai. Coba lagi setelah kuota pulih.", typeof delayMs === "number" && Number.isFinite(delayMs) ? Math.max(0, delayMs) : undefined);
  }
  if (response.status >= 500) {
    throw new JobFailure("UNKNOWN", "PROVIDER_STATUS_UNKNOWN", "Provider melaporkan gangguan setelah pengiriman. Periksa riwayat provider sebelum mengirim ulang.");
  }
  if (!response.ok) {
    const failure = await response.json().catch(() => null) as { error?: { code?: unknown } } | null;
    if (String(failure?.error?.code).endsWith("FreeTierOnly")) throw new JobFailure("FAILED_FINAL", "PROVIDER_REJECTED", "Kuota gratis Qwen untuk model ini sudah habis. Ganti QWEN_MODEL atau aktifkan pembayaran di Alibaba.");
    const auth = response.status === 401 || response.status === 403;
    throw new JobFailure("FAILED_FINAL", auth ? "PROVIDER_AUTH" : "PROVIDER_REJECTED", auth ? "Kredensial provider ditolak." : "Permintaan ditolak provider.");
  }
  try {
    return await response.json();
  } catch {
    throw new JobFailure("FAILED_FINAL", "INVALID_MODEL_OUTPUT", "Provider tidak mengembalikan JSON yang valid.");
  }
}

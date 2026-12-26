import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { db } from "./db.ts";
import { requireCondition } from "./errors.ts";

const derivePassword = promisify(scrypt);
const cookieName = "studio_session";
const sessionAge = 60 * 60 * 24 * 7;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

// Hanya berlaku di `next dev`. Build produksi selalu memakai login asli.
const loginBypassed = () => process.env.NODE_ENV === "development" && process.env.DEV_LOGIN_BYPASS === "true";

export async function getSession() {
  return await cookieSession() ?? (loginBypassed() ? await ownerSession() : null);
}

async function ownerSession() {
  const workspace = await db.workspace.findFirst({ orderBy: { createdAt: "asc" }, include: { owner: true } });
  return workspace && { id: workspace.owner.id, email: workspace.owner.email, workspaceId: workspace.id };
}

async function cookieSession() {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hash(token) },
    include: { user: { include: { workspace: true } } },
  });
  if (!session?.user.workspace || session.expiresAt <= new Date()) return null;
  return { id: session.user.id, email: session.user.email, workspaceId: session.user.workspace.id };
}

export async function requireSession() {
  const user = await getSession();
  requireCondition(user, 401, "UNAUTHENTICATED", "Masuk untuk membuka studio.");
  return user;
}

export async function login(email: string, password: string) {
  const normalized = email.trim().toLowerCase();
  const key = hash(normalized);
  const [attempt] = await db.$queryRaw<{ attempts: number }[]>`
    INSERT INTO "LoginAttempt" ("key", "attempts", "expiresAt")
      VALUES (${key}, 1, now() + interval '15 minutes')
    ON CONFLICT ("key") DO UPDATE
      SET "attempts" = CASE WHEN "LoginAttempt"."expiresAt" <= now() THEN 1 ELSE LEAST("LoginAttempt"."attempts" + 1, 7) END,
          "expiresAt" = CASE WHEN "LoginAttempt"."expiresAt" <= now() THEN EXCLUDED."expiresAt" ELSE "LoginAttempt"."expiresAt" END
    RETURNING "attempts"`;
  requireCondition(attempt.attempts <= 6, 429, "LOGIN_RATE_LIMIT", "Terlalu banyak percobaan. Coba lagi dalam 15 menit.");
  const user = await db.user.findUnique({ where: { email: normalized }, include: { workspace: true } });
  const [salt, expectedHex] = user?.passwordHash.split(":") ?? ["0".repeat(32), "0".repeat(128)];
  const expected = Buffer.from(expectedHex, "hex");
  const actual = await derivePassword(password, salt, 64) as Buffer;
  requireCondition(user?.workspace && expected.length === actual.length && timingSafeEqual(expected, actual), 401, "INVALID_CREDENTIALS", "Nama pengguna atau kata sandi salah.");
  const expiresAt = new Date(Date.now() + sessionAge * 1000);
  const token = randomBytes(32).toString("hex");
  const jar = await cookies();
  const previous = jar.get(cookieName)?.value;
  await db.$transaction([
    db.loginAttempt.deleteMany({ where: { key } }),
    db.session.deleteMany({ where: { userId: user.id, OR: [{ expiresAt: { lte: new Date() } }, ...(previous ? [{ tokenHash: hash(previous) }] : [])] } }),
    db.session.create({ data: { tokenHash: hash(token), userId: user.id, expiresAt } }),
  ]);
  jar.set(cookieName, token, { httpOnly: true, secure: process.env.COOKIE_SECURE === "true", sameSite: "lax", path: "/", expires: expiresAt });
  return { id: user.id, email: user.email };
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: hash(token) } });
  jar.delete(cookieName);
}

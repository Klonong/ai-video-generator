import { PrismaClient } from "@prisma/client";

const globalDb = globalThis as typeof globalThis & { studioDb?: PrismaClient };

export const db = globalDb.studioDb ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalDb.studioDb = db;

import { createCharacter, guard, handle, list, status } from "@/lib/characters.server";

export const GET = (req: Request) => handle(async () => { guard(req); return { characters: await list(), ...status() }; });
export const POST = (req: Request) => handle(async () => { guard(req); return createCharacter(await req.json().catch(() => null)); });

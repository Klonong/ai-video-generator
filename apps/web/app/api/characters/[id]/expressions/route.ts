import { createExpression, guard, handle } from "@/lib/characters.server";

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => { guard(req); return createExpression((await params).id, (await req.json().catch(() => null))?.expression); });

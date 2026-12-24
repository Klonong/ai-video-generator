import { TopBar } from "@/components/app/top-bar";
import { StoreProvider } from "@/lib/store";
import { getSession } from "@/server/auth";
import { db } from "@/server/db";
import { projectInclude, publicProject } from "@/server/projects";
import { redirect } from "next/navigation";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSession();
  if (!user) redirect("/login");
  const rows = await db.project.findMany({
    where: { workspaceId: user.workspaceId, deletedAt: null }, include: projectInclude, orderBy: { updatedAt: "desc" },
  });
  return (
    <StoreProvider initial={rows.map(publicProject)}>
      <div className="flex min-h-dvh flex-col">
        <a href="#konten" className="sr-only focus:not-sr-only focus:p-3">Langsung ke konten</a>
        <TopBar email={user.email} />
        <main id="konten" className="flex flex-1 flex-col">{children}</main>
      </div>
    </StoreProvider>
  );
}

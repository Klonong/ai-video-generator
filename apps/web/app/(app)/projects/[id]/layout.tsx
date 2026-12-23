import { ProjectHeader } from "@/components/app/project-header";

export default function ProjectLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ProjectHeader />
      {children}
    </>
  );
}

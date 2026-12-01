import ProjectsClient from "./page.client";

export const metadata = { title: "Projects", description: "Organize repositories and requirements by project." };

export default async function ProjectsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProjectsClient workspaceId={id} />;
}

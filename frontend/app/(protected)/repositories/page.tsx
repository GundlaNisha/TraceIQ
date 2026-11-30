import { AddRepositoryModal } from "@/features/repositories/components/AddRepositoryModal";
import { ConnectGithubButton } from "@/features/repositories/components/ConnectGithubButton";
import { RepositoryList } from "@/features/repositories/components/RepositoryList";

export const metadata = {
  title: "Repositories",
  description: "Connect and manage your GitHub repositories for code analysis and automated PR reviews.",
};

export default function RepositoriesPage() {
  return (
    <div className="flex flex-col gap-6 pb-12 sm:gap-8">
      <header className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
        <div className="max-w-xl">
          <h1 className="text-3xl font-semibold font-serif text-foreground tracking-tight sm:text-4xl">
            Repositories
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted sm:text-base">
            Connect a repository to start analyzing your codebase.
          </p>
        </div>
        <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center xl:justify-end">
          <AddRepositoryModal />
          <ConnectGithubButton />
        </div>
      </header>
      <RepositoryList />
    </div>
  );
}

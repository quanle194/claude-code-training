import Link from 'next/link';
import { getProjects } from '@/actions/project-actions';
import { ProjectList } from '@/components/projects/project-list';
import { Button } from '@/components/ui/button';

export const dynamic = 'force-dynamic';

type ProjectsPageProps = {
  searchParams: Promise<{ page?: string }>;
};

/**
 * Projects list page - displays paginated list of user's projects
 * Server component that fetches projects on the server
 */
const ProjectsPage = async ({ searchParams }: ProjectsPageProps) => {
  const params = await searchParams;
  const page = Number(params.page) || 1;
  const result = await getProjects(page);

  if (result.error) {
    return (
      <div className="container mx-auto py-8">
        <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded">
          <h2 className="font-semibold mb-2">Error Loading Projects</h2>
          <p>{result.error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold mb-2">Projects</h1>
          <p className="text-muted-foreground">
            Manage and organize your projects
          </p>
        </div>
        <Link href="/projects/new">
          <Button>Create Project</Button>
        </Link>
      </div>

      <ProjectList
        projects={result.data.data}
        pagination={result.data.pagination}
      />
    </div>
  );
};

export default ProjectsPage;

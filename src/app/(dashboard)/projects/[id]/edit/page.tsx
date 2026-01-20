import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getProject } from '@/actions/project-actions';
import { ProjectForm } from '@/components/projects/project-form';
import { Button } from '@/components/ui/button';

export const dynamic = 'force-dynamic';

type EditProjectPageProps = {
  params: Promise<{ id: string }>;
};

/**
 * Edit project page - form for updating an existing project
 * Server component that fetches project data and renders the form
 */
const EditProjectPage = async ({ params }: EditProjectPageProps) => {
  const { id } = await params;
  const result = await getProject(id);

  if (result.error) {
    if (result.error === 'Project not found') {
      notFound();
    }

    return (
      <div className="container mx-auto py-8">
        <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded">
          <h2 className="font-semibold mb-2">Error Loading Project</h2>
          <p>{result.error}</p>
        </div>
      </div>
    );
  }

  const project = result.data;

  return (
    <div className="container mx-auto py-8 max-w-2xl">
      <div className="mb-8">
        <Link href={`/projects/${project.id}`}>
          <Button variant="outline" size="sm" className="mb-4">
            ← Back to Project
          </Button>
        </Link>
        <h1 className="text-3xl font-bold mb-2">Edit Project</h1>
        <p className="text-muted-foreground">
          Update your project information
        </p>
      </div>

      <ProjectForm mode="edit" project={project} />
    </div>
  );
};

export default EditProjectPage;

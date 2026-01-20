import { ProjectForm } from '@/components/projects/project-form';

export const dynamic = 'force-dynamic';

/**
 * New project page - form for creating a new project
 * Server component that renders the project form
 */
const NewProjectPage = () => {
  return (
    <div className="container mx-auto py-8 max-w-2xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Create New Project</h1>
        <p className="text-muted-foreground">
          Fill in the details below to create a new project
        </p>
      </div>

      <ProjectForm mode="create" />
    </div>
  );
};

export default NewProjectPage;

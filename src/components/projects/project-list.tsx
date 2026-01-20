import { ProjectCard } from './project-card';
import { ProjectPagination } from './project-pagination';
import { ProjectEmptyState } from './project-empty-state';
import type { Project, PaginationMeta } from '@/types/project';

type ProjectListProps = {
  projects: Project[];
  pagination: PaginationMeta;
};

/**
 * Project list component displaying paginated projects
 * Server component that renders project cards and pagination
 */
export const ProjectList = ({ projects, pagination }: ProjectListProps) => {
  if (projects.length === 0 && pagination.page === 1) {
    return <ProjectEmptyState />;
  }

  if (projects.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">No projects found on this page.</p>
        <ProjectPagination pagination={pagination} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {projects.map((project) => (
          <ProjectCard key={project.id} project={project} />
        ))}
      </div>
      <ProjectPagination pagination={pagination} />
    </div>
  );
};

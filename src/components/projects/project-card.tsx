import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import type { Project } from '@/types/project';

type ProjectCardProps = {
  project: Project;
};

/**
 * Project card component displaying project summary
 * Used in project list view
 */
export const ProjectCard = ({ project }: ProjectCardProps) => {
  const formattedDate = new Date(project.created_at).toLocaleDateString(
    'en-US',
    {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }
  );

  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardHeader>
        <CardTitle className="text-xl">{project.name}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground mb-4 line-clamp-2">
          {project.description || 'No description provided'}
        </p>
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">
            Created {formattedDate}
          </span>
          <Link href={`/projects/${project.id}`}>
            <Button variant="outline" size="sm">
              View Details
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
};

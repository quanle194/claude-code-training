import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

/**
 * Empty state component shown when user has no projects
 * Encourages user to create their first project
 */
export const ProjectEmptyState = () => {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center justify-center py-12">
        <div className="text-center space-y-4">
          <h3 className="text-2xl font-semibold">No projects yet</h3>
          <p className="text-muted-foreground max-w-sm">
            Get started by creating your first project. Projects help you
            organize and manage your work.
          </p>
          <Link href="/projects/new">
            <Button>Create Your First Project</Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
};

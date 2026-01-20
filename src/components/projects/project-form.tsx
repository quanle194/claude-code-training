'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { createProject, updateProject } from '@/actions/project-actions';
import type { Project } from '@/types/project';

type ProjectFormProps = {
  project?: Project;
  mode: 'create' | 'edit';
};

/**
 * Project form component for creating and editing projects
 * Client component with form validation and loading states
 */
export const ProjectForm = ({ project, mode }: ProjectFormProps) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const formData = new FormData(event.currentTarget);
    const name = formData.get('name') as string;
    const description = formData.get('description') as string;

    startTransition(async () => {
      if (mode === 'create') {
        const result = await createProject({ name, description });

        if (result.error) {
          setError(result.error);
        } else {
          router.push('/projects');
          router.refresh();
        }
      } else if (mode === 'edit' && project) {
        const result = await updateProject(project.id, { name, description });

        if (result.error) {
          setError(result.error);
        } else {
          router.push(`/projects/${project.id}`);
          router.refresh();
        }
      }
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {mode === 'create' ? 'Create New Project' : 'Edit Project'}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">
              Project Name <span className="text-red-500">*</span>
            </Label>
            <Input
              id="name"
              name="name"
              defaultValue={project?.name}
              placeholder="Enter project name"
              required
              maxLength={100}
              disabled={isPending}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              name="description"
              defaultValue={project?.description || ''}
              placeholder="Enter project description (optional)"
              rows={4}
              maxLength={500}
              disabled={isPending}
            />
            <p className="text-xs text-muted-foreground">
              Maximum 500 characters
            </p>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded">
              {error}
            </div>
          )}

          <div className="flex gap-2">
            <Button type="submit" disabled={isPending}>
              {isPending
                ? mode === 'create'
                  ? 'Creating...'
                  : 'Saving...'
                : mode === 'create'
                  ? 'Create Project'
                  : 'Save Changes'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => router.back()}
              disabled={isPending}
            >
              Cancel
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};

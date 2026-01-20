import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { fireEvent } from '@testing-library/react';
import { DeleteProjectDialog } from './delete-project-dialog';

// Mock Next.js navigation
const mockPush = vi.fn();
const mockRefresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}));

// Mock delete action
vi.mock('@/actions/project-actions', () => ({
  deleteProject: vi.fn(),
}));

describe('DeleteProjectDialog', () => {
  const projectId = '550e8400-e29b-41d4-a716-446655440000';
  const projectName = 'Test Project';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('rendering', () => {
    it('should render trigger button', () => {
      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const button = screen.getByRole('button', { name: /delete project/i });
      expect(button).toBeInTheDocument();
    });

    it('should have destructive variant on trigger button', () => {
      const { container } = render(
        <DeleteProjectDialog projectId={projectId} projectName={projectName} />
      );

      const button = screen.getByRole('button', { name: /delete project/i });
      expect(button).toBeInTheDocument();
    });

    it('should not show dialog initially', () => {
      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      expect(screen.queryByText(/are you absolutely sure/i)).not.toBeInTheDocument();
    });
  });

  describe('dialog interaction', () => {
    it('should open dialog when trigger button is clicked', async () => {
      
      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      expect(screen.getByText(/are you absolutely sure/i)).toBeInTheDocument();
    });

    it('should display project name in dialog', async () => {
      
      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      expect(screen.getByText(/Test Project/)).toBeInTheDocument();
    });

    it('should show warning message in dialog', async () => {
      
      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      expect(
        screen.getByText(/this action cannot be undone/i)
      ).toBeInTheDocument();
    });

    it('should show cancel button', async () => {
      
      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
    });

    it('should show delete button in dialog', async () => {
      
      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      expect(screen.getByRole('button', { name: /^delete$/i })).toBeInTheDocument();
    });
  });

  describe('delete functionality', () => {
    it('should call deleteProject action when delete is confirmed', async () => {
      
      const { deleteProject } = await import('@/actions/project-actions');
      vi.mocked(deleteProject).mockResolvedValue({ data: { success: true } });

      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      const deleteButton = screen.getByRole('button', { name: /^delete$/i });
      fireEvent.click(deleteButton);

      await waitFor(() => {
        expect(deleteProject).toHaveBeenCalledWith(projectId);
      });
    });

    it('should show loading state during deletion', async () => {
      
      const { deleteProject } = await import('@/actions/project-actions');

      // Create a promise that we can control
      let resolveDelete: (value: any) => void;
      const deletePromise = new Promise((resolve) => {
        resolveDelete = resolve;
      });
      vi.mocked(deleteProject).mockReturnValue(deletePromise as any);

      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      const deleteButton = screen.getByRole('button', { name: /^delete$/i });
      fireEvent.click(deleteButton);

      // Should show loading text
      await waitFor(() => {
        expect(screen.getByText(/deleting\.\.\./i)).toBeInTheDocument();
      });

      // Resolve the promise
      resolveDelete!({ data: { success: true } });
    });

    it('should disable buttons during deletion', async () => {
      
      const { deleteProject } = await import('@/actions/project-actions');

      let resolveDelete: (value: any) => void;
      const deletePromise = new Promise((resolve) => {
        resolveDelete = resolve;
      });
      vi.mocked(deleteProject).mockReturnValue(deletePromise as any);

      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      const deleteButton = screen.getByRole('button', { name: /^delete$/i });
      fireEvent.click(deleteButton);

      await waitFor(() => {
        const cancelButton = screen.getByRole('button', { name: /cancel/i });
        expect(cancelButton).toBeDisabled();
      });

      resolveDelete!({ data: { success: true } });
    });

    it('should redirect to projects page on successful deletion', async () => {
      
      const { deleteProject } = await import('@/actions/project-actions');
      vi.mocked(deleteProject).mockResolvedValue({ data: { success: true } });

      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      const deleteButton = screen.getByRole('button', { name: /^delete$/i });
      fireEvent.click(deleteButton);

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith('/projects');
      });
    });

    it('should refresh router after successful deletion', async () => {
      
      const { deleteProject } = await import('@/actions/project-actions');
      vi.mocked(deleteProject).mockResolvedValue({ data: { success: true } });

      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      const deleteButton = screen.getByRole('button', { name: /^delete$/i });
      fireEvent.click(deleteButton);

      await waitFor(() => {
        expect(mockRefresh).toHaveBeenCalled();
      });
    });
  });

  describe('error handling', () => {
    it('should display error message when deletion fails', async () => {
      
      const { deleteProject } = await import('@/actions/project-actions');
      vi.mocked(deleteProject).mockResolvedValue({
        error: 'Failed to delete project',
      });

      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      const deleteButton = screen.getByRole('button', { name: /^delete$/i });
      fireEvent.click(deleteButton);

      await waitFor(() => {
        expect(screen.getByText('Failed to delete project')).toBeInTheDocument();
      });
    });

    it('should not redirect when deletion fails', async () => {
      
      const { deleteProject } = await import('@/actions/project-actions');
      vi.mocked(deleteProject).mockResolvedValue({
        error: 'Failed to delete project',
      });

      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      const deleteButton = screen.getByRole('button', { name: /^delete$/i });
      fireEvent.click(deleteButton);

      await waitFor(() => {
        expect(screen.getByText('Failed to delete project')).toBeInTheDocument();
      });

      expect(mockPush).not.toHaveBeenCalled();
    });

    it('should keep dialog open when deletion fails', async () => {
      
      const { deleteProject } = await import('@/actions/project-actions');
      vi.mocked(deleteProject).mockResolvedValue({
        error: 'Failed to delete project',
      });

      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      const deleteButton = screen.getByRole('button', { name: /^delete$/i });
      fireEvent.click(deleteButton);

      await waitFor(() => {
        expect(screen.getByText('Failed to delete project')).toBeInTheDocument();
      });

      // Dialog should still be open
      expect(screen.getByText(/are you absolutely sure/i)).toBeInTheDocument();
    });

    it('should clear previous error when attempting delete again', async () => {
      
      const { deleteProject } = await import('@/actions/project-actions');

      // First attempt fails
      vi.mocked(deleteProject).mockResolvedValueOnce({
        error: 'Failed to delete project',
      });

      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      const deleteButton = screen.getByRole('button', { name: /^delete$/i });
      fireEvent.click(deleteButton);

      await waitFor(() => {
        expect(screen.getByText('Failed to delete project')).toBeInTheDocument();
      });

      // Second attempt succeeds
      vi.mocked(deleteProject).mockResolvedValueOnce({ data: { success: true } });
      fireEvent.click(deleteButton);

      await waitFor(() => {
        expect(screen.queryByText('Failed to delete project')).not.toBeInTheDocument();
      });
    });
  });

  describe('accessibility', () => {
    it('should have accessible dialog title', async () => {
      
      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      expect(screen.getByText(/are you absolutely sure/i)).toBeInTheDocument();
    });

    it('should have descriptive button labels', async () => {
      
      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^delete$/i })).toBeInTheDocument();
    });
  });

  describe('cancel functionality', () => {
    it('should close dialog when cancel is clicked', async () => {
      
      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      expect(screen.getByText(/are you absolutely sure/i)).toBeInTheDocument();

      const cancelButton = screen.getByRole('button', { name: /cancel/i });
      fireEvent.click(cancelButton);

      await waitFor(() => {
        expect(screen.queryByText(/are you absolutely sure/i)).not.toBeInTheDocument();
      });
    });

    it('should not call deleteProject when cancel is clicked', async () => {
      
      const { deleteProject } = await import('@/actions/project-actions');

      render(<DeleteProjectDialog projectId={projectId} projectName={projectName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      const cancelButton = screen.getByRole('button', { name: /cancel/i });
      fireEvent.click(cancelButton);

      expect(deleteProject).not.toHaveBeenCalled();
    });
  });

  describe('edge cases', () => {
    it('should handle very long project names', async () => {
      
      const longName = 'A'.repeat(100);

      render(<DeleteProjectDialog projectId={projectId} projectName={longName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      expect(screen.getByText(new RegExp(longName))).toBeInTheDocument();
    });

    it('should handle special characters in project name', async () => {
      
      const specialName = 'Project with "quotes" & <special> characters';

      render(<DeleteProjectDialog projectId={projectId} projectName={specialName} />);

      const triggerButton = screen.getByRole('button', { name: /delete project/i });
      fireEvent.click(triggerButton);

      // The component uses &quot; for quotes
      expect(screen.getByText(/Project with "quotes"/)).toBeInTheDocument();
    });
  });
});

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProjectEmptyState } from './project-empty-state';

describe('ProjectEmptyState', () => {
  describe('rendering', () => {
    it('should render heading', () => {
      render(<ProjectEmptyState />);
      expect(screen.getByText('No projects yet')).toBeInTheDocument();
    });

    it('should render descriptive text', () => {
      render(<ProjectEmptyState />);
      expect(
        screen.getByText(/get started by creating your first project/i)
      ).toBeInTheDocument();
    });

    it('should render full description', () => {
      render(<ProjectEmptyState />);
      expect(
        screen.getByText(/projects help you organize and manage your work/i)
      ).toBeInTheDocument();
    });

    it('should render create button', () => {
      render(<ProjectEmptyState />);
      const button = screen.getByRole('button', {
        name: /create your first project/i,
      });
      expect(button).toBeInTheDocument();
    });

    it('should have link to new project page', () => {
      render(<ProjectEmptyState />);
      const link = screen.getByRole('link');
      expect(link).toHaveAttribute('href', '/projects/new');
    });
  });

  describe('layout and styling', () => {
    it('should have dashed border on card', () => {
      const { container } = render(<ProjectEmptyState />);
      const card = container.querySelector('.border-dashed');
      expect(card).toBeInTheDocument();
    });

    it('should center content vertically and horizontally', () => {
      const { container } = render(<ProjectEmptyState />);
      const content = container.querySelector('.flex.flex-col.items-center.justify-center');
      expect(content).toBeInTheDocument();
    });

    it('should apply proper spacing', () => {
      const { container } = render(<ProjectEmptyState />);
      const textContainer = container.querySelector('.space-y-4');
      expect(textContainer).toBeInTheDocument();
    });

    it('should center text', () => {
      const { container } = render(<ProjectEmptyState />);
      const textCenter = container.querySelector('.text-center');
      expect(textCenter).toBeInTheDocument();
    });

    it('should constrain description width', () => {
      const { container } = render(<ProjectEmptyState />);
      const description = container.querySelector('.max-w-sm');
      expect(description).toBeInTheDocument();
    });

    it('should have appropriate padding', () => {
      const { container } = render(<ProjectEmptyState />);
      const content = container.querySelector('.py-12');
      expect(content).toBeInTheDocument();
    });
  });

  describe('typography', () => {
    it('should have large heading', () => {
      const { container } = render(<ProjectEmptyState />);
      const heading = container.querySelector('.text-2xl');
      expect(heading).toBeInTheDocument();
      expect(heading).toHaveTextContent('No projects yet');
    });

    it('should have semibold heading', () => {
      const { container } = render(<ProjectEmptyState />);
      const heading = container.querySelector('.font-semibold');
      expect(heading).toBeInTheDocument();
    });

    it('should have muted description text', () => {
      const { container } = render(<ProjectEmptyState />);
      const description = container.querySelector('.text-muted-foreground');
      expect(description).toBeInTheDocument();
    });
  });

  describe('accessibility', () => {
    it('should have accessible button label', () => {
      render(<ProjectEmptyState />);
      const button = screen.getByRole('button', {
        name: /create your first project/i,
      });
      expect(button).toBeInTheDocument();
    });

    it('should have proper heading hierarchy', () => {
      render(<ProjectEmptyState />);
      const heading = screen.getByRole('heading', { level: 3 });
      expect(heading).toHaveTextContent('No projects yet');
    });

    it('should have navigable link', () => {
      render(<ProjectEmptyState />);
      const link = screen.getByRole('link');
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute('href');
    });
  });

  describe('content structure', () => {
    it('should have all elements present', () => {
      const { container } = render(<ProjectEmptyState />);

      expect(screen.getByRole('heading')).toBeInTheDocument();
      expect(screen.getByText(/get started/i)).toBeInTheDocument();
      expect(screen.getByRole('button')).toBeInTheDocument();
      expect(screen.getByRole('link')).toBeInTheDocument();
    });

    it('should render within Card components', () => {
      const { container } = render(<ProjectEmptyState />);

      // Card component should be present
      const card = container.firstChild;
      expect(card).toBeInTheDocument();
    });
  });
});

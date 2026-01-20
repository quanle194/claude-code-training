import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProjectList } from './project-list';
import type { Project, PaginationMeta } from '@/types/project';

// Mock child components
vi.mock('./project-card', () => ({
  ProjectCard: ({ project }: { project: Project }) => (
    <div data-testid="project-card">{project.name}</div>
  ),
}));

vi.mock('./project-pagination', () => ({
  ProjectPagination: ({ pagination }: { pagination: PaginationMeta }) => (
    <div data-testid="project-pagination">
      Page {pagination.page} of {pagination.totalPages}
    </div>
  ),
}));

vi.mock('./project-empty-state', () => ({
  ProjectEmptyState: () => <div data-testid="project-empty-state">No projects</div>,
}));

const mockProjects: Project[] = [
  {
    id: '1',
    user_id: 'user-1',
    name: 'Project 1',
    description: 'Description 1',
    created_at: '2024-01-01T00:00:00.000Z',
    updated_at: '2024-01-01T00:00:00.000Z',
  },
  {
    id: '2',
    user_id: 'user-1',
    name: 'Project 2',
    description: 'Description 2',
    created_at: '2024-01-02T00:00:00.000Z',
    updated_at: '2024-01-02T00:00:00.000Z',
  },
  {
    id: '3',
    user_id: 'user-1',
    name: 'Project 3',
    description: null,
    created_at: '2024-01-03T00:00:00.000Z',
    updated_at: '2024-01-03T00:00:00.000Z',
  },
];

const createPagination = (overrides: Partial<PaginationMeta> = {}): PaginationMeta => ({
  page: 1,
  pageSize: 10,
  totalCount: 3,
  totalPages: 1,
  ...overrides,
});

describe('ProjectList', () => {
  describe('with projects', () => {
    it('should render project cards', () => {
      const pagination = createPagination();
      render(<ProjectList projects={mockProjects} pagination={pagination} />);

      expect(screen.getByText('Project 1')).toBeInTheDocument();
      expect(screen.getByText('Project 2')).toBeInTheDocument();
      expect(screen.getByText('Project 3')).toBeInTheDocument();
    });

    it('should render correct number of project cards', () => {
      const pagination = createPagination();
      render(<ProjectList projects={mockProjects} pagination={pagination} />);

      const projectCards = screen.getAllByTestId('project-card');
      expect(projectCards).toHaveLength(3);
    });

    it('should render pagination component', () => {
      const pagination = createPagination({ totalPages: 5 });
      render(<ProjectList projects={mockProjects} pagination={pagination} />);

      expect(screen.getByTestId('project-pagination')).toBeInTheDocument();
    });

    it('should pass pagination data correctly', () => {
      const pagination = createPagination({ page: 2, totalPages: 5 });
      render(<ProjectList projects={mockProjects} pagination={pagination} />);

      expect(screen.getByText('Page 2 of 5')).toBeInTheDocument();
    });

    it('should render projects in grid layout', () => {
      const pagination = createPagination();
      const { container } = render(
        <ProjectList projects={mockProjects} pagination={pagination} />
      );

      const grid = container.querySelector('.grid');
      expect(grid).toBeInTheDocument();
      expect(grid).toHaveClass('gap-4', 'md:grid-cols-2', 'lg:grid-cols-3');
    });

    it('should render single project', () => {
      const pagination = createPagination({ totalCount: 1 });
      render(<ProjectList projects={[mockProjects[0]]} pagination={pagination} />);

      const projectCards = screen.getAllByTestId('project-card');
      expect(projectCards).toHaveLength(1);
      expect(screen.getByText('Project 1')).toBeInTheDocument();
    });
  });

  describe('empty state on first page', () => {
    it('should render empty state when no projects on page 1', () => {
      const pagination = createPagination({ page: 1, totalCount: 0, totalPages: 0 });
      render(<ProjectList projects={[]} pagination={pagination} />);

      expect(screen.getByTestId('project-empty-state')).toBeInTheDocument();
    });

    it('should not render project cards in empty state', () => {
      const pagination = createPagination({ page: 1, totalCount: 0, totalPages: 0 });
      render(<ProjectList projects={[]} pagination={pagination} />);

      expect(screen.queryByTestId('project-card')).not.toBeInTheDocument();
    });

    it('should not render pagination in empty state on page 1', () => {
      const pagination = createPagination({ page: 1, totalCount: 0, totalPages: 0 });
      render(<ProjectList projects={[]} pagination={pagination} />);

      expect(screen.queryByTestId('project-pagination')).not.toBeInTheDocument();
    });
  });

  describe('empty page (not first page)', () => {
    it('should render "No projects found" message on empty non-first page', () => {
      const pagination = createPagination({ page: 2, totalCount: 10, totalPages: 2 });
      render(<ProjectList projects={[]} pagination={pagination} />);

      expect(screen.getByText('No projects found on this page.')).toBeInTheDocument();
    });

    it('should render pagination on empty non-first page', () => {
      const pagination = createPagination({ page: 2, totalCount: 10, totalPages: 2 });
      render(<ProjectList projects={[]} pagination={pagination} />);

      expect(screen.getByTestId('project-pagination')).toBeInTheDocument();
    });

    it('should not render empty state on empty non-first page', () => {
      const pagination = createPagination({ page: 2, totalCount: 10, totalPages: 2 });
      render(<ProjectList projects={[]} pagination={pagination} />);

      expect(screen.queryByTestId('project-empty-state')).not.toBeInTheDocument();
    });

    it('should center the "No projects found" message', () => {
      const pagination = createPagination({ page: 3, totalCount: 20, totalPages: 3 });
      const { container } = render(
        <ProjectList projects={[]} pagination={pagination} />
      );

      const message = container.querySelector('.text-center');
      expect(message).toBeInTheDocument();
    });
  });

  describe('layout and styling', () => {
    it('should have proper spacing between elements', () => {
      const pagination = createPagination();
      const { container } = render(
        <ProjectList projects={mockProjects} pagination={pagination} />
      );

      const wrapper = container.querySelector('.space-y-6');
      expect(wrapper).toBeInTheDocument();
    });

    it('should apply responsive grid classes', () => {
      const pagination = createPagination();
      const { container } = render(
        <ProjectList projects={mockProjects} pagination={pagination} />
      );

      const grid = container.querySelector('.grid');
      expect(grid).toHaveClass('md:grid-cols-2');
      expect(grid).toHaveClass('lg:grid-cols-3');
    });
  });

  describe('edge cases', () => {
    it('should handle large number of projects', () => {
      const largeProjectList: Project[] = Array.from({ length: 50 }, (_, i) => ({
        id: `project-${i}`,
        user_id: 'user-1',
        name: `Project ${i}`,
        description: `Description ${i}`,
        created_at: '2024-01-01T00:00:00.000Z',
        updated_at: '2024-01-01T00:00:00.000Z',
      }));

      const pagination = createPagination({
        page: 1,
        totalCount: 50,
        totalPages: 5,
      });

      render(<ProjectList projects={largeProjectList} pagination={pagination} />);

      const projectCards = screen.getAllByTestId('project-card');
      expect(projectCards).toHaveLength(50);
    });

    it('should handle projects with null descriptions', () => {
      const projectsWithNullDesc: Project[] = [
        {
          ...mockProjects[0],
          description: null,
        },
      ];

      const pagination = createPagination({ totalCount: 1 });
      render(<ProjectList projects={projectsWithNullDesc} pagination={pagination} />);

      expect(screen.getByTestId('project-card')).toBeInTheDocument();
    });

    it('should handle projects with empty string descriptions', () => {
      const projectsWithEmptyDesc: Project[] = [
        {
          ...mockProjects[0],
          description: '',
        },
      ];

      const pagination = createPagination({ totalCount: 1 });
      render(<ProjectList projects={projectsWithEmptyDesc} pagination={pagination} />);

      expect(screen.getByTestId('project-card')).toBeInTheDocument();
    });
  });

  describe('pagination integration', () => {
    it('should show pagination when there are multiple pages', () => {
      const pagination = createPagination({
        page: 1,
        totalCount: 100,
        totalPages: 10,
      });

      render(<ProjectList projects={mockProjects} pagination={pagination} />);

      expect(screen.getByTestId('project-pagination')).toBeInTheDocument();
    });

    it('should show pagination even with one page if projects exist', () => {
      const pagination = createPagination({
        page: 1,
        totalCount: 3,
        totalPages: 1,
      });

      render(<ProjectList projects={mockProjects} pagination={pagination} />);

      // Pagination component will decide whether to render based on totalPages
      // But it should receive the pagination data
      const paginationElement = screen.queryByTestId('project-pagination');
      // The pagination component itself decides not to render for single page
      // This test verifies the list component attempts to render it
      expect(paginationElement).toBeInTheDocument();
    });
  });

  describe('key prop handling', () => {
    it('should use project id as key for each card', () => {
      const pagination = createPagination();
      const { container } = render(
        <ProjectList projects={mockProjects} pagination={pagination} />
      );

      // All project cards should be rendered
      const projectCards = container.querySelectorAll('[data-testid="project-card"]');
      expect(projectCards).toHaveLength(3);
    });
  });
});

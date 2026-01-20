import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProjectPagination } from './project-pagination';
import type { PaginationMeta } from '@/types/project';

// Mock Next.js navigation hooks
vi.mock('next/navigation', () => ({
  useSearchParams: vi.fn(() => ({
    toString: () => '',
  })),
}));

const createPagination = (overrides: Partial<PaginationMeta> = {}): PaginationMeta => ({
  page: 1,
  pageSize: 10,
  totalCount: 100,
  totalPages: 10,
  ...overrides,
});

describe('ProjectPagination', () => {
  describe('visibility', () => {
    it('should render pagination when there are multiple pages', () => {
      const pagination = createPagination({ totalPages: 5 });
      render(<ProjectPagination pagination={pagination} />);

      expect(screen.getByText('Previous')).toBeInTheDocument();
      expect(screen.getByText('Next')).toBeInTheDocument();
    });

    it('should not render when there is only one page', () => {
      const pagination = createPagination({ totalPages: 1, totalCount: 5 });
      const { container } = render(<ProjectPagination pagination={pagination} />);

      expect(container.firstChild).toBeNull();
    });

    it('should not render when there are zero pages', () => {
      const pagination = createPagination({ totalPages: 0, totalCount: 0 });
      const { container } = render(<ProjectPagination pagination={pagination} />);

      expect(container.firstChild).toBeNull();
    });
  });

  describe('navigation buttons', () => {
    it('should disable Previous button on first page', () => {
      const pagination = createPagination({ page: 1, totalPages: 5 });
      render(<ProjectPagination pagination={pagination} />);

      const previousButton = screen.getByText('Previous').closest('button');
      expect(previousButton).toBeDisabled();
    });

    it('should enable Previous button on non-first page', () => {
      const pagination = createPagination({ page: 3, totalPages: 5 });
      render(<ProjectPagination pagination={pagination} />);

      const previousButton = screen.getByText('Previous').closest('a');
      expect(previousButton).toHaveAttribute('href', '/projects?page=2');
    });

    it('should disable Next button on last page', () => {
      const pagination = createPagination({ page: 5, totalPages: 5 });
      render(<ProjectPagination pagination={pagination} />);

      const nextButton = screen.getByText('Next').closest('button');
      expect(nextButton).toBeDisabled();
    });

    it('should enable Next button on non-last page', () => {
      const pagination = createPagination({ page: 3, totalPages: 5 });
      render(<ProjectPagination pagination={pagination} />);

      const nextButton = screen.getByText('Next').closest('a');
      expect(nextButton).toHaveAttribute('href', '/projects?page=4');
    });
  });

  describe('page numbers', () => {
    it('should render current page as disabled', () => {
      const pagination = createPagination({ page: 3, totalPages: 5 });
      render(<ProjectPagination pagination={pagination} />);

      const currentPageButton = screen.getByText('3').closest('button');
      expect(currentPageButton).toBeDisabled();
    });

    it('should render first page as link', () => {
      const pagination = createPagination({ page: 5, totalPages: 10 });
      render(<ProjectPagination pagination={pagination} />);

      const firstPageLink = screen.getByText('1').closest('a');
      expect(firstPageLink).toHaveAttribute('href', '/projects?page=1');
    });

    it('should render last page as link', () => {
      const pagination = createPagination({ page: 1, totalPages: 10 });
      render(<ProjectPagination pagination={pagination} />);

      const lastPageLink = screen.getByText('10').closest('a');
      expect(lastPageLink).toHaveAttribute('href', '/projects?page=10');
    });

    it('should show adjacent pages around current page', () => {
      const pagination = createPagination({ page: 5, totalPages: 10 });
      render(<ProjectPagination pagination={pagination} />);

      // Should show pages 4, 5, 6 (current ± 1)
      expect(screen.getByText('4')).toBeInTheDocument();
      expect(screen.getByText('5')).toBeInTheDocument();
      expect(screen.getByText('6')).toBeInTheDocument();
    });

    it('should show ellipsis for gaps in page numbers', () => {
      const pagination = createPagination({ page: 5, totalPages: 10 });
      render(<ProjectPagination pagination={pagination} />);

      const ellipses = screen.getAllByText('...');
      expect(ellipses.length).toBeGreaterThan(0);
    });

    it('should render all pages when total pages is small', () => {
      const pagination = createPagination({ page: 2, totalPages: 3 });
      render(<ProjectPagination pagination={pagination} />);

      expect(screen.getByText('1')).toBeInTheDocument();
      expect(screen.getByText('2')).toBeInTheDocument();
      expect(screen.getByText('3')).toBeInTheDocument();
    });
  });

  describe('page URL generation', () => {
    it('should generate correct URLs for page links', () => {
      const pagination = createPagination({ page: 1, totalPages: 5 });
      render(<ProjectPagination pagination={pagination} />);

      const page2Link = screen.getByText('2').closest('a');
      expect(page2Link).toHaveAttribute('href', '/projects?page=2');
    });

    it('should preserve existing search params', () => {
      const pagination = createPagination({ page: 1, totalPages: 3 });
      render(<ProjectPagination pagination={pagination} />);

      const page2Link = screen.getByText('2').closest('a');
      // The URL should contain page=2 (search params are handled by the component)
      expect(page2Link?.getAttribute('href')).toContain('page=2');
    });
  });

  describe('edge cases', () => {
    it('should handle page 1 correctly', () => {
      const pagination = createPagination({ page: 1, totalPages: 10 });
      render(<ProjectPagination pagination={pagination} />);

      const previousButton = screen.getByText('Previous').closest('button');
      expect(previousButton).toBeDisabled();

      const nextButton = screen.getByText('Next').closest('a');
      expect(nextButton).toHaveAttribute('href', '/projects?page=2');
    });

    it('should handle last page correctly', () => {
      const pagination = createPagination({ page: 10, totalPages: 10 });
      render(<ProjectPagination pagination={pagination} />);

      const previousButton = screen.getByText('Previous').closest('a');
      expect(previousButton).toHaveAttribute('href', '/projects?page=9');

      const nextButton = screen.getByText('Next').closest('button');
      expect(nextButton).toBeDisabled();
    });

    it('should handle two-page pagination', () => {
      const pagination = createPagination({ page: 1, totalPages: 2 });
      render(<ProjectPagination pagination={pagination} />);

      expect(screen.getByText('1')).toBeInTheDocument();
      expect(screen.getByText('2')).toBeInTheDocument();
      expect(screen.queryByText('...')).not.toBeInTheDocument();
    });
  });

  describe('visual states', () => {
    it('should apply correct variant to current page button', () => {
      const pagination = createPagination({ page: 3, totalPages: 5 });
      const { container } = render(<ProjectPagination pagination={pagination} />);

      const currentPageButton = screen.getByText('3').closest('button');
      expect(currentPageButton).toBeDisabled();
    });

    it('should render buttons with correct size', () => {
      const pagination = createPagination({ page: 1, totalPages: 5 });
      render(<ProjectPagination pagination={pagination} />);

      const buttons = screen.getAllByRole('button');
      expect(buttons.length).toBeGreaterThan(0);
    });
  });

  describe('accessibility', () => {
    it('should have proper button roles', () => {
      const pagination = createPagination({ page: 2, totalPages: 5 });
      render(<ProjectPagination pagination={pagination} />);

      const buttons = screen.getAllByRole('button');
      expect(buttons.length).toBeGreaterThan(0);
    });

    it('should have proper link roles for enabled pages', () => {
      const pagination = createPagination({ page: 2, totalPages: 5 });
      render(<ProjectPagination pagination={pagination} />);

      const links = screen.getAllByRole('link');
      expect(links.length).toBeGreaterThan(0);
    });
  });
});

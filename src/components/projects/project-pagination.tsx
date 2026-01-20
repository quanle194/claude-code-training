'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import type { PaginationMeta } from '@/types/project';

type ProjectPaginationProps = {
  pagination: PaginationMeta;
};

/**
 * Pagination component for project list
 * Client component for URL parameter handling
 */
export const ProjectPagination = ({ pagination }: ProjectPaginationProps) => {
  const searchParams = useSearchParams();
  const { page, totalPages } = pagination;

  if (totalPages <= 1) {
    return null;
  }

  const createPageUrl = (pageNum: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('page', pageNum.toString());
    return `/projects?${params.toString()}`;
  };

  const hasPrevious = page > 1;
  const hasNext = page < totalPages;

  return (
    <div className="flex items-center justify-center gap-2 mt-8">
      <Button
        variant="outline"
        size="sm"
        disabled={!hasPrevious}
        asChild={hasPrevious}
      >
        {hasPrevious ? (
          <Link href={createPageUrl(page - 1)}>Previous</Link>
        ) : (
          <span>Previous</span>
        )}
      </Button>

      <div className="flex items-center gap-1">
        {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
          const isCurrentPage = pageNum === page;
          const showPage =
            pageNum === 1 ||
            pageNum === totalPages ||
            (pageNum >= page - 1 && pageNum <= page + 1);

          if (!showPage) {
            if (pageNum === page - 2 || pageNum === page + 2) {
              return (
                <span key={pageNum} className="px-2 text-muted-foreground">
                  ...
                </span>
              );
            }
            return null;
          }

          return (
            <Button
              key={pageNum}
              variant={isCurrentPage ? 'default' : 'outline'}
              size="sm"
              disabled={isCurrentPage}
              asChild={!isCurrentPage}
            >
              {isCurrentPage ? (
                <span>{pageNum}</span>
              ) : (
                <Link href={createPageUrl(pageNum)}>{pageNum}</Link>
              )}
            </Button>
          );
        })}
      </div>

      <Button variant="outline" size="sm" disabled={!hasNext} asChild={hasNext}>
        {hasNext ? (
          <Link href={createPageUrl(page + 1)}>Next</Link>
        ) : (
          <span>Next</span>
        )}
      </Button>
    </div>
  );
};

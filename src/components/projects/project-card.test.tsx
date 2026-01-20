import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProjectCard } from './project-card';
import type { Project } from '@/types/project';

const mockProject: Project = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  user_id: 'user-123',
  name: 'Test Project',
  description: 'This is a test project description',
  created_at: '2024-01-15T10:30:00.000Z',
  updated_at: '2024-01-15T10:30:00.000Z',
};

describe('ProjectCard', () => {
  it('should render project name', () => {
    render(<ProjectCard project={mockProject} />);
    expect(screen.getByText('Test Project')).toBeInTheDocument();
  });

  it('should render project description', () => {
    render(<ProjectCard project={mockProject} />);
    expect(
      screen.getByText('This is a test project description')
    ).toBeInTheDocument();
  });

  it('should render formatted creation date', () => {
    render(<ProjectCard project={mockProject} />);
    expect(screen.getByText(/Created Jan 15, 2024/)).toBeInTheDocument();
  });

  it('should render "View Details" button', () => {
    render(<ProjectCard project={mockProject} />);
    const button = screen.getByRole('button', { name: /view details/i });
    expect(button).toBeInTheDocument();
  });

  it('should link to project detail page', () => {
    render(<ProjectCard project={mockProject} />);
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', `/projects/${mockProject.id}`);
  });

  it('should render "No description provided" when description is null', () => {
    const projectWithoutDesc: Project = {
      ...mockProject,
      description: null,
    };
    render(<ProjectCard project={projectWithoutDesc} />);
    expect(screen.getByText('No description provided')).toBeInTheDocument();
  });

  it('should render "No description provided" when description is empty string', () => {
    const projectWithEmptyDesc: Project = {
      ...mockProject,
      description: '',
    };
    render(<ProjectCard project={projectWithEmptyDesc} />);
    expect(screen.getByText('No description provided')).toBeInTheDocument();
  });

  it('should apply hover shadow class', () => {
    const { container } = render(<ProjectCard project={mockProject} />);
    const card = container.querySelector('.hover\\:shadow-md');
    expect(card).toBeInTheDocument();
  });

  it('should truncate long descriptions with line-clamp', () => {
    const { container } = render(<ProjectCard project={mockProject} />);
    const description = container.querySelector('.line-clamp-2');
    expect(description).toBeInTheDocument();
    expect(description).toHaveTextContent('This is a test project description');
  });

  it('should format different dates correctly', () => {
    const projectWithDifferentDate: Project = {
      ...mockProject,
      created_at: '2023-12-25T00:00:00.000Z',
    };
    render(<ProjectCard project={projectWithDifferentDate} />);
    expect(screen.getByText(/Created Dec 25, 2023/)).toBeInTheDocument();
  });

});

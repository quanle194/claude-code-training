/**
 * Badge component for displaying permissions
 */

import type { Permission } from '@/types/rbac';

export type PermissionBadgeProps = {
  permission: Permission;
  className?: string;
};

const categoryColors: Record<string, string> = {
  company: 'bg-purple-100 text-purple-800 border-purple-200',
  project: 'bg-green-100 text-green-800 border-green-200',
  document: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  user: 'bg-blue-100 text-blue-800 border-blue-200',
  audit: 'bg-red-100 text-red-800 border-red-200',
  role: 'bg-indigo-100 text-indigo-800 border-indigo-200',
};

export const PermissionBadge = ({
  permission,
  className = '',
}: PermissionBadgeProps) => {
  const badgeClass =
    categoryColors[permission.category] || 'bg-gray-100 text-gray-800 border-gray-200';

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${badgeClass} ${className}`}
      title={permission.description || undefined}
    >
      {permission.name}
    </span>
  );
};

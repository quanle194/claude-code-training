/**
 * Badge component for displaying access levels
 */

import type { AccessLevel } from '@/types/rbac';

export type AccessLevelBadgeProps = {
  level: AccessLevel;
  className?: string;
};

const levelColors: Record<AccessLevel, string> = {
  view: 'bg-gray-100 text-gray-800 border-gray-200',
  upload: 'bg-blue-100 text-blue-800 border-blue-200',
  edit: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  approve: 'bg-purple-100 text-purple-800 border-purple-200',
  admin: 'bg-red-100 text-red-800 border-red-200',
};

const levelLabels: Record<AccessLevel, string> = {
  view: 'View',
  upload: 'Upload',
  edit: 'Edit',
  approve: 'Approve',
  admin: 'Admin',
};

export const AccessLevelBadge = ({
  level,
  className = '',
}: AccessLevelBadgeProps) => {
  const badgeClass = levelColors[level];

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${badgeClass} ${className}`}
    >
      {levelLabels[level]}
    </span>
  );
};

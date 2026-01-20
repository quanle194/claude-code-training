/**
 * Badge component for displaying user groups
 */

import type { UserGroup } from '@/types/organization';

export type UserGroupBadgeProps = {
  group: UserGroup;
  className?: string;
};

const groupColors: Record<UserGroup, string> = {
  owner: 'bg-purple-100 text-purple-800 border-purple-200',
  consultant: 'bg-blue-100 text-blue-800 border-blue-200',
  designer: 'bg-green-100 text-green-800 border-green-200',
  contractor: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  supplier: 'bg-orange-100 text-orange-800 border-orange-200',
};

const groupLabels: Record<UserGroup, string> = {
  owner: 'Owner',
  consultant: 'Consultant',
  designer: 'Designer',
  contractor: 'Contractor',
  supplier: 'Supplier',
};

export const UserGroupBadge = ({
  group,
  className = '',
}: UserGroupBadgeProps) => {
  const badgeClass = groupColors[group];

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${badgeClass} ${className}`}
    >
      {groupLabels[group]}
    </span>
  );
};

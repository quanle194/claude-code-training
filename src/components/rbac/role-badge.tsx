/**
 * Badge component for displaying roles
 */

import type { Role } from '@/types/rbac';

export type RoleBadgeProps = {
  role: Role;
  className?: string;
};

export const RoleBadge = ({ role, className = '' }: RoleBadgeProps) => {
  const badgeClass = role.is_system
    ? 'bg-blue-100 text-blue-800 border-blue-200'
    : 'bg-gray-100 text-gray-800 border-gray-200';

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${badgeClass} ${className}`}
    >
      {role.is_system && (
        <svg
          className="mr-1 h-3 w-3"
          fill="currentColor"
          viewBox="0 0 20 20"
        >
          <path
            fillRule="evenodd"
            d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z"
            clipRule="evenodd"
          />
        </svg>
      )}
      {role.name}
    </span>
  );
};

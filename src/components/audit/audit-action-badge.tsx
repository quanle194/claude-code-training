/**
 * Badge component for displaying audit actions
 */

export type AuditActionBadgeProps = {
  action: string;
  className?: string;
};

const getActionColor = (action: string): string => {
  if (action.includes('create')) {
    return 'bg-green-100 text-green-800 border-green-200';
  }
  if (action.includes('update')) {
    return 'bg-blue-100 text-blue-800 border-blue-200';
  }
  if (action.includes('delete') || action.includes('revoke')) {
    return 'bg-red-100 text-red-800 border-red-200';
  }
  if (action.includes('login') || action.includes('logout')) {
    return 'bg-purple-100 text-purple-800 border-purple-200';
  }
  return 'bg-gray-100 text-gray-800 border-gray-200';
};

const formatAction = (action: string): string => {
  return action
    .split('.')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
};

export const AuditActionBadge = ({
  action,
  className = '',
}: AuditActionBadgeProps) => {
  const badgeClass = getActionColor(action);

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${badgeClass} ${className}`}
    >
      {formatAction(action)}
    </span>
  );
};

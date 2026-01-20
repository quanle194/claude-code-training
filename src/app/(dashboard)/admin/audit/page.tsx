/**
 * Audit logs page
 */

export const dynamic = 'force-dynamic';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getAuditLogs } from '@/actions/audit-actions';
import { canViewAudit } from '@/lib/services/permission-service';
import { AuditActionBadge } from '@/components/audit/audit-action-badge';

const AuditPage = async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/sign-in');
  }

  const hasPermission = await canViewAudit(user.id);

  if (!hasPermission) {
    return (
      <div className="container mx-auto py-8">
        <h1 className="text-3xl font-bold mb-6">Audit Logs</h1>
        <Card className="p-6">
          <p className="text-red-600">You don't have permission to view audit logs</p>
        </Card>
      </div>
    );
  }

  const logsResult = await getAuditLogs({ page: 1, page_size: 50 });

  if (!logsResult.success) {
    return (
      <div className="container mx-auto py-8">
        <h1 className="text-3xl font-bold mb-6">Audit Logs</h1>
        <Card className="p-6">
          <p className="text-red-600">Failed to load audit logs</p>
        </Card>
      </div>
    );
  }

  const { logs, total_count, page, page_size } = logsResult.data!;

  return (
    <div className="container mx-auto py-8">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold">Audit Logs</h1>
          <p className="text-gray-600 mt-1">
            {total_count} total audit events
          </p>
        </div>
        <Button variant="outline">
          Export to CSV
        </Button>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b">
              <tr className="text-left">
                <th className="px-6 py-3 text-sm font-semibold">Date/Time</th>
                <th className="px-6 py-3 text-sm font-semibold">User</th>
                <th className="px-6 py-3 text-sm font-semibold">Action</th>
                <th className="px-6 py-3 text-sm font-semibold">Resource</th>
                <th className="px-6 py-3 text-sm font-semibold">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 text-sm">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="px-6 py-4 text-sm">
                    {log.user_name || (
                      <span className="text-gray-500 italic">System</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <AuditActionBadge action={log.action} />
                  </td>
                  <td className="px-6 py-4 text-sm">
                    <div>
                      <div className="font-medium">{log.resource_type}</div>
                      {log.resource_name && (
                        <div className="text-gray-600 text-xs">
                          {log.resource_name}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">
                    {log.ip_address || '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {logs.length === 0 && (
            <div className="text-center py-12">
              <p className="text-gray-500">No audit logs found</p>
            </div>
          )}
        </div>

        {total_count > page_size && (
          <div className="border-t px-6 py-4">
            <div className="flex justify-between items-center">
              <p className="text-sm text-gray-600">
                Showing {(page - 1) * page_size + 1} to{' '}
                {Math.min(page * page_size, total_count)} of {total_count} entries
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page === 1}>
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page * page_size >= total_count}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};

export default AuditPage;

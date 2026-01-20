/**
 * Roles management page
 */

export const dynamic = 'force-dynamic';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getCompanyRoles } from '@/actions/rbac-actions';
import { checkPermission } from '@/lib/services/permission-service';
import { RoleBadge } from '@/components/rbac/role-badge';
import { PermissionBadge } from '@/components/rbac/permission-badge';

const RolesPage = async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/sign-in');
  }

  const canManage = await checkPermission(user.id, 'manage_roles');
  const rolesResult = await getCompanyRoles();

  if (!rolesResult.success) {
    return (
      <div className="container mx-auto py-8">
        <h1 className="text-3xl font-bold mb-6">Roles & Permissions</h1>
        <Card className="p-6">
          <p className="text-red-600">Failed to load roles</p>
        </Card>
      </div>
    );
  }

  const roles = rolesResult.data || [];

  return (
    <div className="container mx-auto py-8">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Roles & Permissions</h1>
        {canManage && (
          <Button>
            Create Custom Role
          </Button>
        )}
      </div>

      <div className="space-y-4">
        {roles.map((role) => (
          <Card key={role.id} className="p-6">
            <div className="flex justify-between items-start mb-4">
              <div>
                <RoleBadge role={role} className="mb-2" />
                <h3 className="text-lg font-semibold">{role.name}</h3>
                {role.description && (
                  <p className="text-sm text-gray-600 mt-1">
                    {role.description}
                  </p>
                )}
              </div>
              {canManage && !role.is_system && (
                <div className="flex gap-2">
                  <Button variant="outline" size="sm">
                    Edit
                  </Button>
                  <Button variant="outline" size="sm">
                    Delete
                  </Button>
                </div>
              )}
            </div>

            <div>
              <h4 className="text-sm font-semibold mb-2">Permissions:</h4>
              <div className="flex flex-wrap gap-2">
                {role.permissions.length > 0 ? (
                  role.permissions.map((permission) => (
                    <PermissionBadge key={permission.id} permission={permission} />
                  ))
                ) : (
                  <p className="text-sm text-gray-500">No permissions assigned</p>
                )}
              </div>
            </div>

            {role.is_system && (
              <p className="text-xs text-gray-500 mt-4 italic">
                System roles cannot be modified or deleted
              </p>
            )}
          </Card>
        ))}
      </div>

      {roles.length === 0 && (
        <Card className="p-12">
          <div className="text-center">
            <p className="text-gray-500">No roles found</p>
          </div>
        </Card>
      )}
    </div>
  );
};

export default RolesPage;

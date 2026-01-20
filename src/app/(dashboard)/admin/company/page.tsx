/**
 * Company settings page
 */

export const dynamic = 'force-dynamic';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getCurrentCompany } from '@/actions/organization-actions';
import { isCompanyAdmin } from '@/lib/services/permission-service';

const CompanyPage = async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/sign-in');
  }

  // Check if user is company admin
  const canManage = await isCompanyAdmin(user.id);

  const companyResult = await getCurrentCompany();

  if (!companyResult.success || !companyResult.data) {
    return (
      <div className="container mx-auto py-8">
        <h1 className="text-3xl font-bold mb-6">Company Settings</h1>
        <Card className="p-6">
          <p className="text-red-600">Failed to load company information</p>
        </Card>
      </div>
    );
  }

  const company = companyResult.data;

  return (
    <div className="container mx-auto py-8">
      <h1 className="text-3xl font-bold mb-6">Company Settings</h1>

      <Card className="p-6">
        <div className="space-y-6">
          <div>
            <Label htmlFor="name">Company Name</Label>
            <Input id="name" value={company.name} disabled={!canManage} />
          </div>

          <div>
            <Label htmlFor="slug">Company Slug</Label>
            <Input
              id="slug"
              value={company.slug}
              disabled
              className="bg-gray-50"
            />
            <p className="text-sm text-gray-500 mt-1">
              Company slug cannot be changed
            </p>
          </div>

          <div>
            <Label htmlFor="domain">Email Domain</Label>
            <Input
              id="domain"
              value={company.domain || ''}
              placeholder="example.com"
              disabled={!canManage}
            />
            <p className="text-sm text-gray-500 mt-1">
              Users with this email domain can auto-join your company
            </p>
          </div>

          <div>
            <Label>Status</Label>
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
                  company.is_active
                    ? 'bg-green-100 text-green-800'
                    : 'bg-red-100 text-red-800'
                }`}
              >
                {company.is_active ? 'Active' : 'Inactive'}
              </span>
            </div>
          </div>

          {canManage && (
            <div className="flex justify-end">
              <Button>Save Changes</Button>
            </div>
          )}

          {!canManage && (
            <p className="text-sm text-gray-500 italic">
              You don't have permission to edit company settings. Contact your
              administrator.
            </p>
          )}
        </div>
      </Card>

      <Card className="p-6 mt-6">
        <h2 className="text-xl font-semibold mb-4">Company Information</h2>
        <dl className="space-y-2 text-sm">
          <div>
            <dt className="font-medium text-gray-700">Created</dt>
            <dd className="text-gray-600">
              {new Date(company.created_at).toLocaleDateString()}
            </dd>
          </div>
          <div>
            <dt className="font-medium text-gray-700">Last Updated</dt>
            <dd className="text-gray-600">
              {new Date(company.updated_at).toLocaleDateString()}
            </dd>
          </div>
        </dl>
      </Card>
    </div>
  );
};

export default CompanyPage;

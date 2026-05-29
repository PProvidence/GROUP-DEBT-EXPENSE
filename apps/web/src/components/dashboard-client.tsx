'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { RequireAuth, useAuth } from '../lib/auth';
import { GroupSummary } from '../lib/types';
import { AppShell } from './app-shell';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardBody, CardHeader } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';

const groupSchema = z.object({
  name: z.string().min(2).max(120),
  currency: z.string().regex(/^[A-Z]{3}$/)
});

type GroupFormValues = z.infer<typeof groupSchema>;

export function DashboardClient() {
  return (
    <RequireAuth>
      <AppShell>
        <DashboardContent />
      </AppShell>
    </RequireAuth>
  );
}

function DashboardContent() {
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const groupsQuery = useQuery({
    queryKey: ['groups'],
    queryFn: () => api<GroupSummary[]>('/groups')
  });
  const form = useForm<GroupFormValues>({
    resolver: zodResolver(groupSchema),
    defaultValues: { name: '', currency: 'NGN' }
  });
  const createGroup = useMutation({
    mutationFn: (values: GroupFormValues) =>
      api<GroupSummary>('/groups', {
        method: 'POST',
        body: values
      }),
    onSuccess: async () => {
      form.reset({ name: '', currency: 'NGN' });
      await queryClient.invalidateQueries({ queryKey: ['groups'] });
    }
  });

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Groups</h1>
            <p className="text-sm text-muted-foreground">Track expenses, balances, and settlement history.</p>
          </div>
        </div>
        {groupsQuery.isLoading && <p className="text-sm text-muted-foreground">Loading groups...</p>}
        {groupsQuery.isError && <p className="text-sm text-danger">Could not load groups.</p>}
        <div className="grid gap-3 md:grid-cols-2">
          {groupsQuery.data?.map((group) => (
            <Link key={group.id} href={`/groups/${group.id}`}>
              <Card className="transition hover:-translate-y-0.5 hover:shadow-soft">
                <CardBody>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-semibold">{group.name}</h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {group.memberCount} members · {group.currency}
                      </p>
                    </div>
                    <Badge>{group.role}</Badge>
                  </div>
                  <p className="mt-4 text-xs text-muted-foreground">Balance version {group.balanceVersion}</p>
                </CardBody>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <Card>
        <CardHeader>
          <h2 className="font-semibold">Create group</h2>
        </CardHeader>
        <CardBody>
          <form
            className="space-y-4"
            onSubmit={form.handleSubmit((values) => createGroup.mutate(values))}
          >
            <div className="space-y-2">
              <Label>Name</Label>
              <Input placeholder="Roommates" {...form.register('name')} />
            </div>
            <div className="space-y-2">
              <Label>Currency</Label>
              <Input maxLength={3} {...form.register('currency')} />
            </div>
            {createGroup.isError && <p className="text-sm text-danger">Could not create group.</p>}
            <Button className="w-full" type="submit" disabled={createGroup.isPending}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create group
            </Button>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}

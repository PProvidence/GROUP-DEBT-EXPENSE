'use client';

import { useMutation } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { GroupDetail } from '../../lib/types';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select } from '../ui/select';

export function InviteMemberForm({ group, onInvited }: { group: GroupDetail; onInvited: () => Promise<void> }) {
  const { api } = useAuth();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'MEMBER' | 'ADMIN'>('MEMBER');
  const [error, setError] = useState<string | null>(null);
  const invite = useMutation({
    mutationFn: () =>
      api(`/groups/${group.id}/invitations`, {
        method: 'POST',
        body: { email, role }
      }),
    onSuccess: async () => {
      setEmail('');
      setError(null);
      await onInvited();
    },
    onError: (caught) => {
      setError(caught instanceof ApiError ? caught.message : 'Could not invite member.');
    }
  });

  return (
    <form
      className="flex w-full flex-wrap items-start gap-2 sm:w-auto"
      onSubmit={(event) => {
        event.preventDefault();
        invite.mutate();
      }}
    >
      <div className="min-w-[220px] flex-1">
        <Input type="email" placeholder="member@example.com" value={email} onChange={(event) => setEmail(event.target.value)} />
        {error && <p className="mt-1 text-xs text-danger">{error}</p>}
      </div>
      <Select className="w-32" value={role} onChange={(event) => setRole(event.target.value as 'MEMBER' | 'ADMIN')}>
        <option value="MEMBER">Member</option>
        <option value="ADMIN">Admin</option>
      </Select>
      <Button type="submit" disabled={invite.isPending || !email}>
        <UserPlus className="h-4 w-4" aria-hidden="true" />
        Invite
      </Button>
    </form>
  );
}

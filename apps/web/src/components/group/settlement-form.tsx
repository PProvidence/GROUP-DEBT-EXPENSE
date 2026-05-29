'use client';

import { useMutation } from '@tanstack/react-query';
import { HandCoins } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { GroupDetail, SimplifiedSettlement } from '../../lib/types';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardBody, CardHeader } from '../ui/card';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Select } from '../ui/select';

export function SettlementForm({
  group,
  suggestions,
  onCreated
}: {
  group: GroupDetail;
  suggestions: SimplifiedSettlement[];
  onCreated: () => Promise<void>;
}) {
  const { api } = useAuth();
  const members = useMemo(() => group.members.filter((member) => member.status === 'ACTIVE' && member.user), [group]);
  const firstSuggestion = suggestions[0];
  const [payerId, setPayerId] = useState(firstSuggestion?.fromUserId ?? '');
  const [receiverId, setReceiverId] = useState(firstSuggestion?.toUserId ?? '');
  const [amount, setAmount] = useState(firstSuggestion?.amount ?? '');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const createSettlement = useMutation({
    mutationFn: () =>
      api(`/groups/${group.id}/settlements`, {
        method: 'POST',
        body: { payerId, receiverId, amount, note: note || undefined }
      }),
    onSuccess: async () => {
      setError(null);
      setAmount('');
      setNote('');
      await onCreated();
    },
    onError: (caught) => {
      setError(caught instanceof ApiError ? caught.message : 'Could not record settlement.');
    }
  });

  function useSuggestion(suggestion: SimplifiedSettlement) {
    setPayerId(suggestion.fromUserId);
    setReceiverId(suggestion.toUserId);
    setAmount(suggestion.amount);
  }

  return (
    <Card>
      <CardHeader>
        <h2 className="font-semibold">Record settlement</h2>
      </CardHeader>
      <CardBody>
        <div className="mb-4 flex flex-wrap gap-2">
          {suggestions.map((suggestion) => (
            <button
              key={`${suggestion.fromUserId}-${suggestion.toUserId}-${suggestion.amount}`}
              className="rounded-md border border-border bg-white px-3 py-2 text-left text-sm hover:bg-muted"
              onClick={() => useSuggestion(suggestion)}
              type="button"
            >
              <span className="font-medium">{suggestion.from?.name}</span> pays <span className="font-medium">{suggestion.to?.name}</span>{' '}
              <Badge>{group.currency} {suggestion.amount}</Badge>
            </button>
          ))}
        </div>
        <form
          className="grid gap-4 md:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            createSettlement.mutate();
          }}
        >
          <div className="space-y-2">
            <Label>Payer</Label>
            <Select value={payerId} onChange={(event) => setPayerId(event.target.value)}>
              <option value="">Select payer</option>
              {members.map((member) => (
                <option key={member.userId ?? member.id} value={member.userId ?? ''}>
                  {member.user?.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Receiver</Label>
            <Select value={receiverId} onChange={(event) => setReceiverId(event.target.value)}>
              <option value="">Select receiver</option>
              {members.map((member) => (
                <option key={member.userId ?? member.id} value={member.userId ?? ''}>
                  {member.user?.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Amount</Label>
            <Input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Note</Label>
            <Input value={note} onChange={(event) => setNote(event.target.value)} />
          </div>
          {error && <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-danger md:col-span-2">{error}</p>}
          <div className="md:col-span-2">
            <Button type="submit" disabled={createSettlement.isPending || !payerId || !receiverId || !amount}>
              <HandCoins className="h-4 w-4" aria-hidden="true" />
              Record settlement
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

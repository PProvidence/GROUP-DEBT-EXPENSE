'use client';

import { useMutation } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { GroupDetail } from '../../lib/types';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardBody, CardHeader } from '../ui/card';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Select } from '../ui/select';

const expenseSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(1000).optional(),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Use a valid money amount.'),
  payerId: z.string().min(1)
});

type ExpenseFormValues = z.infer<typeof expenseSchema>;
type SplitType = 'EQUAL' | 'CUSTOM' | 'PERCENTAGE';

export function AddExpenseForm({ group, onCreated }: { group: GroupDetail; onCreated: () => Promise<void> }) {
  const { api } = useAuth();
  const activeMembers = useMemo(() => group.members.filter((member) => member.status === 'ACTIVE' && member.user), [group]);
  const [splitType, setSplitType] = useState<SplitType>('EQUAL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});
  const [percentages, setPercentages] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const form = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      title: '',
      description: '',
      amount: '',
      payerId: ''
    }
  });

  useEffect(() => {
    const userIds = activeMembers.map((member) => member.userId).filter((userId): userId is string => Boolean(userId));
    setSelectedIds(userIds);
    if (userIds[0]) {
      form.setValue('payerId', userIds[0]);
    }
  }, [activeMembers, form]);

  const createExpense = useMutation({
    mutationFn: (body: unknown) =>
      api(`/groups/${group.id}/expenses`, {
        method: 'POST',
        body
      }),
    onSuccess: async () => {
      setError(null);
      form.reset({ title: '', description: '', amount: '', payerId: activeMembers[0]?.userId ?? '' });
      await onCreated();
    },
    onError: (caught) => {
      setError(caught instanceof ApiError ? caught.message : 'Could not create expense.');
    }
  });

  function toggleParticipant(userId: string) {
    setSelectedIds((current) => (current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId]));
  }

  function submit(values: ExpenseFormValues) {
    if (selectedIds.length === 0) {
      setError('Select at least one participant.');
      return;
    }

    const common = {
      title: values.title,
      description: values.description || undefined,
      amount: values.amount,
      payerId: values.payerId,
      splitType
    };

    const body =
      splitType === 'EQUAL'
        ? { ...common, participants: selectedIds }
        : {
            ...common,
            splits: selectedIds.map((userId) => ({
              userId,
              ...(splitType === 'CUSTOM' ? { amount: customAmounts[userId] ?? '' } : { percentage: percentages[userId] ?? '' })
            }))
          };

    createExpense.mutate(body);
  }

  return (
    <Card>
      <CardHeader>
        <h2 className="font-semibold">Add expense</h2>
      </CardHeader>
      <CardBody>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={form.handleSubmit(submit)}>
          <div className="space-y-2">
            <Label>Title</Label>
            <Input placeholder="Dinner" {...form.register('title')} />
          </div>
          <div className="space-y-2">
            <Label>Amount</Label>
            <Input inputMode="decimal" placeholder="12000.00" {...form.register('amount')} />
          </div>
          <div className="space-y-2">
            <Label>Payer</Label>
            <Select {...form.register('payerId')}>
              {activeMembers.map((member) => (
                <option key={member.userId ?? member.id} value={member.userId ?? ''}>
                  {member.user?.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Split type</Label>
            <Select value={splitType} onChange={(event) => setSplitType(event.target.value as SplitType)}>
              <option value="EQUAL">Equal</option>
              <option value="CUSTOM">Custom</option>
              <option value="PERCENTAGE">Percentage</option>
            </Select>
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>Description</Label>
            <Input placeholder="Optional note" {...form.register('description')} />
          </div>
          <div className="space-y-3 md:col-span-2">
            <Label>Participants</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {activeMembers.map((member) => {
                const userId = member.userId ?? '';
                const selected = selectedIds.includes(userId);
                return (
                  <div key={member.id} className="rounded-md border border-border p-3">
                    <label className="flex items-center justify-between gap-3">
                      <span>
                        <span className="block text-sm font-medium">{member.user?.name}</span>
                        <span className="block text-xs text-muted-foreground">{member.user?.email}</span>
                      </span>
                      <input type="checkbox" checked={selected} onChange={() => toggleParticipant(userId)} />
                    </label>
                    {selected && splitType !== 'EQUAL' && (
                      <Input
                        className="mt-3"
                        placeholder={splitType === 'CUSTOM' ? 'Amount' : 'Percent'}
                        value={splitType === 'CUSTOM' ? customAmounts[userId] ?? '' : percentages[userId] ?? ''}
                        onChange={(event) =>
                          splitType === 'CUSTOM'
                            ? setCustomAmounts((current) => ({ ...current, [userId]: event.target.value }))
                            : setPercentages((current) => ({ ...current, [userId]: event.target.value }))
                        }
                      />
                    )}
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge>{selectedIds.length} selected</Badge>
              <Badge>{splitType.toLowerCase()} split</Badge>
            </div>
          </div>
          {error && <p className="md:col-span-2 rounded-md bg-rose-50 px-3 py-2 text-sm text-danger">{error}</p>}
          <div className="md:col-span-2">
            <Button type="submit" disabled={createExpense.isPending}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add expense
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

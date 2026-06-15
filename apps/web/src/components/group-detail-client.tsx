'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ReceiptText, Scale, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { RequireAuth, useAuth } from '../lib/auth';
import { cn } from '../lib/utils';
import {
  BalanceResponse,
  Expense,
  GroupDetail,
  Paginated,
  Settlement,
  SimplifiedResponse
} from '../lib/types';
import { AddExpenseForm } from './group/add-expense-form';
import { InviteMemberForm } from './group/invite-member-form';
import { SettlementForm } from './group/settlement-form';
import { AppShell } from './app-shell';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardBody, CardHeader } from './ui/card';

type TabKey = 'expenses' | 'balances' | 'settlements';

export function GroupDetailClient({ groupId }: { groupId: string }) {
  return (
    <RequireAuth>
      <AppShell>
        <GroupDetailContent groupId={groupId} />
      </AppShell>
    </RequireAuth>
  );
}

function GroupDetailContent({ groupId }: { groupId: string }) {
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>('expenses');

  const groupQuery = useQuery({
    queryKey: ['group', groupId],
    queryFn: () => api<GroupDetail>(`/groups/${groupId}`)
  });
  const expensesQuery = useQuery({
    queryKey: ['expenses', groupId],
    queryFn: () => api<Paginated<Expense>>(`/groups/${groupId}/expenses`, { query: { pageSize: 50 } })
  });
  const balancesQuery = useQuery({
    queryKey: ['balances', groupId],
    queryFn: () => api<BalanceResponse>(`/groups/${groupId}/balances`)
  });
  const simplifiedQuery = useQuery({
    queryKey: ['simplified', groupId],
    queryFn: () => api<SimplifiedResponse>(`/groups/${groupId}/balances/simplified`)
  });
  const settlementsQuery = useQuery({
    queryKey: ['settlements', groupId],
    queryFn: () => api<Paginated<Settlement>>(`/groups/${groupId}/settlements`, { query: { pageSize: 50 } })
  });

  const refreshFinancialViews = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['group', groupId] }),
      queryClient.invalidateQueries({ queryKey: ['expenses', groupId] }),
      queryClient.invalidateQueries({ queryKey: ['balances', groupId] }),
      queryClient.invalidateQueries({ queryKey: ['simplified', groupId] }),
      queryClient.invalidateQueries({ queryKey: ['settlements', groupId] })
    ]);
  };

  const voidExpense = useMutation({
    mutationFn: (expenseId: string) =>
      api(`/groups/${groupId}/expenses/${expenseId}`, {
        method: 'DELETE'
      }),
    onSuccess: refreshFinancialViews
  });

  const group = groupQuery.data;
  const activeMembers = useMemo(() => group?.members.filter((member) => member.status === 'ACTIVE' && member.user) ?? [], [group]);

  if (groupQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">Loading group...</p>;
  }

  if (!group) {
    return <p className="text-sm text-danger">Group could not be loaded.</p>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/dashboard" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </Link>
          <h1 className="text-2xl font-semibold">{group.name}</h1>
          <p className="text-sm text-muted-foreground">
            {group.currency} · balance version {group.balanceVersion}
          </p>
        </div>
        <InviteMemberForm group={group} onInvited={() => queryClient.invalidateQueries({ queryKey: ['group', groupId] })} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <TabButton active={tab === 'expenses'} onClick={() => setTab('expenses')} icon={<ReceiptText className="h-4 w-4" />}>
              Expenses
            </TabButton>
            <TabButton active={tab === 'balances'} onClick={() => setTab('balances')} icon={<Scale className="h-4 w-4" />}>
              Balances
            </TabButton>
            <TabButton active={tab === 'settlements'} onClick={() => setTab('settlements')} icon={<Users className="h-4 w-4" />}>
              Settlements
            </TabButton>
          </div>

          {tab === 'expenses' && (
            <div className="space-y-4">
              <AddExpenseForm group={group} onCreated={refreshFinancialViews} />
              <Card>
                <CardHeader>
                  <h2 className="font-semibold">Expense history</h2>
                </CardHeader>
                <CardBody className="space-y-3">
                  {expensesQuery.data?.items.length === 0 && <p className="text-sm text-muted-foreground">No expenses yet.</p>}
                  {expensesQuery.data?.items.map((expense) => {
                    const isVoided = expense.status === 'VOIDED';

                    return (
                      <div key={expense.id} className={cn('rounded-md border border-border p-4', isVoided && 'bg-muted/40')}>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className={cn('font-medium', isVoided && 'text-muted-foreground line-through')}>{expense.title}</h3>
                              {isVoided && <Badge>Removed</Badge>}
                            </div>
                            <p className="text-sm text-muted-foreground">
                              Paid by {expense.payer.name} · {expense.splitType.toLowerCase()} split
                            </p>
                          </div>
                          <div className="text-right">
                            <p className={cn('font-semibold', isVoided && 'text-muted-foreground line-through')}>
                              {expense.currency} {expense.amount}
                            </p>
                            {!isVoided && (
                              <Button variant="ghost" className="mt-1 h-8 px-2 text-xs" onClick={() => voidExpense.mutate(expense.id)}>
                                Remove
                              </Button>
                            )}
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {expense.splits.map((split) => (
                            <Badge key={split.userId}>
                              {split.user.name}: {expense.currency} {split.amount}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </CardBody>
              </Card>
            </div>
          )}

          {tab === 'balances' && (
            <BalancesView balances={balancesQuery.data} simplified={simplifiedQuery.data} />
          )}

          {tab === 'settlements' && (
            <div className="space-y-4">
              <SettlementForm group={group} suggestions={simplifiedQuery.data?.settlements ?? []} onCreated={refreshFinancialViews} />
              <Card>
                <CardHeader>
                  <h2 className="font-semibold">Settlement history</h2>
                </CardHeader>
                <CardBody className="space-y-3">
                  {settlementsQuery.data?.items.length === 0 && <p className="text-sm text-muted-foreground">No settlements recorded.</p>}
                  {settlementsQuery.data?.items.map((settlement) => (
                    <div key={settlement.id} className="flex items-center justify-between gap-3 rounded-md border border-border p-3">
                      <div>
                        <p className="font-medium">
                          {settlement.payer.name} paid {settlement.receiver.name}
                        </p>
                        <p className="text-sm text-muted-foreground">{new Date(settlement.createdAt).toLocaleString()}</p>
                      </div>
                      <p className="font-semibold">
                        {settlement.currency} {settlement.amount}
                      </p>
                    </div>
                  ))}
                </CardBody>
              </Card>
            </div>
          )}
        </div>

        <Card>
          <CardHeader>
            <h2 className="font-semibold">Members</h2>
          </CardHeader>
          <CardBody className="space-y-3">
            {activeMembers.map((member) => (
              <div key={member.id} className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">{member.user?.name}</p>
                  <p className="text-xs text-muted-foreground">{member.user?.email}</p>
                </div>
                <Badge>{member.role}</Badge>
              </div>
            ))}
            {group.members.some((member) => member.status === 'INVITED') && (
              <div className="border-t border-border pt-3">
                <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">Pending</p>
                {group.members
                  .filter((member) => member.status === 'INVITED')
                  .map((member) => (
                    <p key={member.id} className="text-sm text-muted-foreground">
                      {member.invitedEmail}
                    </p>
                  ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  children
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Button variant={active ? 'primary' : 'secondary'} onClick={onClick}>
      {icon}
      {children}
    </Button>
  );
}

function BalancesView({ balances, simplified }: { balances?: BalanceResponse; simplified?: SimplifiedResponse }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Balances</h2>
        </CardHeader>
        <CardBody className="space-y-3">
          {!balances && <p className="text-sm text-muted-foreground">Loading balances...</p>}
          {balances?.balances.map((balance) => (
            <div key={balance.userId} className="flex items-center justify-between gap-3 rounded-md border border-border p-3">
              <div>
                <p className="font-medium">{balance.user?.name ?? balance.userId}</p>
                <p className="text-sm text-muted-foreground">{balance.state.toLowerCase()}</p>
              </div>
              <Badge tone={balance.state === 'OWED' ? 'credit' : balance.state === 'OWES' ? 'debt' : 'neutral'}>
                {balances.currency} {balance.amount}
              </Badge>
            </div>
          ))}
        </CardBody>
      </Card>
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Simplified settlements</h2>
        </CardHeader>
        <CardBody className="space-y-3">
          {!simplified && <p className="text-sm text-muted-foreground">Loading suggestions...</p>}
          {simplified?.settlements.length === 0 && <p className="text-sm text-muted-foreground">Everyone is settled.</p>}
          {simplified?.settlements.map((settlement) => (
            <div key={`${settlement.fromUserId}-${settlement.toUserId}-${settlement.amount}`} className="rounded-md border border-border p-3">
              <p className="font-medium">
                {settlement.from?.name ?? settlement.fromUserId} pays {settlement.to?.name ?? settlement.toUserId}
              </p>
              <p className="text-sm text-muted-foreground">
                {simplified.currency} {settlement.amount}
              </p>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}

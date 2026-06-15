export interface UserSummary {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string | null;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export interface AuthResponse {
  user: UserSummary;
  tokens: Tokens;
}

export interface GroupSummary {
  id: string;
  name: string;
  currency: string;
  role: 'OWNER' | 'ADMIN' | 'MEMBER';
  memberCount: number;
  balanceVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface GroupMember {
  id: string;
  groupId: string;
  userId: string | null;
  invitedEmail: string | null;
  role: 'OWNER' | 'ADMIN' | 'MEMBER';
  status: 'INVITED' | 'ACTIVE' | 'REMOVED';
  user: UserSummary | null;
}

export interface GroupDetail {
  id: string;
  name: string;
  currency: string;
  balanceVersion: number;
  createdBy: UserSummary;
  members: GroupMember[];
}

export interface Expense {
  id: string;
  title: string;
  description?: string | null;
  amount: string;
  currency: string;
  splitType: 'EQUAL' | 'CUSTOM' | 'PERCENTAGE';
  status: 'ACTIVE' | 'VOIDED';
  occurredAt: string;
  payer: UserSummary;
  splits: Array<{
    userId: string;
    amount: string;
    percentageBasisPoints?: number | null;
    user: UserSummary;
  }>;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface BalanceResponse {
  groupId: string;
  currency: string;
  balanceVersion: number;
  totalCredit: string;
  totalDebt: string;
  balances: Array<{
    userId: string;
    amount: string;
    state: 'OWED' | 'OWES' | 'SETTLED';
    user: UserSummary | null;
  }>;
}

export interface SimplifiedSettlement {
  fromUserId: string;
  toUserId: string;
  amount: string;
  from: UserSummary | null;
  to: UserSummary | null;
}

export interface SimplifiedResponse {
  groupId: string;
  currency: string;
  settlements: SimplifiedSettlement[];
}

export interface Settlement {
  id: string;
  amount: string;
  currency: string;
  note?: string | null;
  createdAt: string;
  payer: UserSummary;
  receiver: UserSummary;
  createdBy: UserSummary;
}

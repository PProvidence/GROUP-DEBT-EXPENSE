import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export async function lockGroupForFinancialMutation(tx: Prisma.TransactionClient, groupId: string): Promise<void> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "groups"
    WHERE id = ${groupId} AND "deleted_at" IS NULL
    FOR UPDATE
  `;

  if (rows.length === 0) {
    throw new NotFoundException('Group not found.');
  }
}

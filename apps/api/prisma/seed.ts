import { Prisma, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const passwordHash = await bcrypt.hash('Password123!', 12);

  const [ada, ben, chi] = await Promise.all(
    [
      { email: 'ada@example.com', name: 'Ada' },
      { email: 'ben@example.com', name: 'Ben' },
      { email: 'chi@example.com', name: 'Chi' }
    ].map((user) =>
      prisma.user.upsert({
        where: { email: user.email },
        update: { name: user.name },
        create: { ...user, passwordHash }
      })
    )
  );

  const group = await prisma.group.upsert({
    where: { id: 'seed-roommates' },
    update: { name: 'Roommates', currency: 'NGN' },
    create: {
      id: 'seed-roommates',
      name: 'Roommates',
      currency: 'NGN',
      createdById: ada.id,
      members: {
        create: [
          { userId: ada.id, role: 'OWNER', status: 'ACTIVE', joinedAt: new Date() },
          { userId: ben.id, role: 'MEMBER', status: 'ACTIVE', joinedAt: new Date() },
          { userId: chi.id, role: 'MEMBER', status: 'ACTIVE', joinedAt: new Date() }
        ]
      }
    }
  });

  const existingExpense = await prisma.expense.findFirst({
    where: { groupId: group.id, title: 'Dinner' }
  });

  if (!existingExpense) {
    await prisma.expense.create({
      data: {
        groupId: group.id,
        payerId: ada.id,
        createdById: ada.id,
        title: 'Dinner',
        description: 'Seed dinner split equally.',
        amount: new Prisma.Decimal('12000.00'),
        currency: 'NGN',
        splitType: 'EQUAL',
        splits: {
          create: [
            { userId: ada.id, amount: new Prisma.Decimal('4000.00') },
            { userId: ben.id, amount: new Prisma.Decimal('4000.00') },
            { userId: chi.id, amount: new Prisma.Decimal('4000.00') }
          ]
        }
      }
    });

    await prisma.settlement.create({
      data: {
        groupId: group.id,
        payerId: ben.id,
        receiverId: ada.id,
        createdById: ben.id,
        amount: new Prisma.Decimal('2000.00'),
        currency: 'NGN',
        note: 'Partial dinner repayment'
      }
    });
  }

  console.log('Seed complete. Login with ada@example.com / Password123!');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

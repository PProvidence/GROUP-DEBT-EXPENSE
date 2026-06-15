import { Prisma, PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import * as bcrypt from 'bcryptjs';

// 1. Establish a native Node-Postgres connection pool
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// 2. Wrap it inside Prisma's driver engine adapter
const adapter = new PrismaPg(pool);

// 3. Inject the driver adapter into the Prisma 7 client constructor
const prisma = new PrismaClient({ adapter });

async function main(): Promise<void> {
  const passwordHash = await bcrypt.hash('Password123!', 12);

  const [provi, ted, dora] = await Promise.all(
    [
      { email: 'providentialprov1@gmail.com', name: 'Provi' },
      { email: 'theodorevictor235@gmail.com', name: 'Ted' },
      { email: 'oduoktheodora@gmail.com', name: 'Dora' }
    ].map((user) =>
      prisma.user.upsert({
        where: { email: user.email },
        update: { name: user.name, passwordHash },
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
      createdById: provi.id,
      members: {
        create: [
          { userId: provi.id, role: 'OWNER', status: 'ACTIVE', joinedAt: new Date() },
          { userId: ted.id, role: 'MEMBER', status: 'ACTIVE', joinedAt: new Date() },
          { userId: dora.id, role: 'MEMBER', status: 'ACTIVE', joinedAt: new Date() }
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
        payerId: provi.id,
        createdById: provi.id,
        title: 'Dinner',
        description: 'Seed dinner split equally.',
        amount: new Prisma.Decimal('12000.00'),
        currency: 'NGN',
        splitType: 'EQUAL',
        splits: {
          create: [
            { userId: provi.id, amount: new Prisma.Decimal('4000.00') },
            { userId: ted.id, amount: new Prisma.Decimal('4000.00') },
            { userId: dora.id, amount: new Prisma.Decimal('4000.00') }
          ]
        }
      }
    });

    await prisma.settlement.create({
      data: {
        groupId: group.id,
        payerId: ted.id,
        receiverId: provi.id,
        createdById: ted.id,
        amount: new Prisma.Decimal('2000.00'),
        currency: 'NGN',
        note: 'Partial dinner repayment'
      }
    });
  }

  console.log('Seed complete. Login with providentialprov1@gmail.com / Password123!');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

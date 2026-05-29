import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('debt flow (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule]
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true
      })
    );
    await app.init();
    prisma = app.get(PrismaService);
    await cleanDatabase(prisma);
  });

  afterAll(async () => {
    await cleanDatabase(prisma);
    await app.close();
  });

  it('creates a group, expense, simplified debts, and partial settlement', async () => {
    const ada = await register('ada-flow@example.com', 'Ada');
    const ben = await register('ben-flow@example.com', 'Ben');
    const chi = await register('chi-flow@example.com', 'Chi');

    const groupId = (
      await request(app.getHttpServer())
        .post('/api/v1/groups')
        .set(auth(ada.tokens.accessToken))
        .send({ name: 'Trip', currency: 'NGN' })
        .expect(201)
    ).body.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/groups/${groupId}/invitations`)
      .set(auth(ada.tokens.accessToken))
      .send({ email: ben.user.email, role: 'MEMBER' })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/groups/${groupId}/invitations`)
      .set(auth(ada.tokens.accessToken))
      .send({ email: chi.user.email, role: 'MEMBER' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/groups/${groupId}/expenses`)
      .set(auth(ada.tokens.accessToken))
      .send({
        title: 'Dinner',
        amount: '120.00',
        payerId: ada.user.id,
        splitType: 'EQUAL',
        participants: [ada.user.id, ben.user.id, chi.user.id]
      })
      .expect(201);

    const balances = await request(app.getHttpServer())
      .get(`/api/v1/groups/${groupId}/balances`)
      .set(auth(ada.tokens.accessToken))
      .expect(200);

    const byUser = new Map(balances.body.balances.map((balance: { userId: string; amount: string }) => [balance.userId, balance.amount]));
    expect(byUser.get(ada.user.id)).toBe('80.00');
    expect(byUser.get(ben.user.id)).toBe('-40.00');
    expect(byUser.get(chi.user.id)).toBe('-40.00');

    const simplified = await request(app.getHttpServer())
      .get(`/api/v1/groups/${groupId}/balances/simplified`)
      .set(auth(ada.tokens.accessToken))
      .expect(200);
    expect(simplified.body.settlements).toHaveLength(2);

    await request(app.getHttpServer())
      .post(`/api/v1/groups/${groupId}/settlements`)
      .set(auth(ben.tokens.accessToken))
      .send({
        payerId: ben.user.id,
        receiverId: ada.user.id,
        amount: '10.00',
        note: 'Partial dinner payment'
      })
      .expect(201);

    const afterSettlement = await request(app.getHttpServer())
      .get(`/api/v1/groups/${groupId}/balances`)
      .set(auth(ada.tokens.accessToken))
      .expect(200);
    const afterByUser = new Map(
      afterSettlement.body.balances.map((balance: { userId: string; amount: string }) => [balance.userId, balance.amount])
    );
    expect(afterByUser.get(ada.user.id)).toBe('70.00');
    expect(afterByUser.get(ben.user.id)).toBe('-30.00');
    expect(afterByUser.get(chi.user.id)).toBe('-40.00');
  });

  it('serializes concurrent financial mutations for the same group', async () => {
    const owner = await register('owner-concurrent@example.com', 'Owner');
    const groupId = (
      await request(app.getHttpServer())
        .post('/api/v1/groups')
        .set(auth(owner.tokens.accessToken))
        .send({ name: 'Concurrent', currency: 'NGN' })
        .expect(201)
    ).body.id as string;

    await Promise.all(
      ['Snacks', 'Fuel'].map((title) =>
        request(app.getHttpServer())
          .post(`/api/v1/groups/${groupId}/expenses`)
          .set(auth(owner.tokens.accessToken))
          .send({
            title,
            amount: '30.00',
            payerId: owner.user.id,
            splitType: 'EQUAL',
            participants: [owner.user.id]
          })
          .expect(201)
      )
    );

    const expenses = await request(app.getHttpServer())
      .get(`/api/v1/groups/${groupId}/expenses`)
      .set(auth(owner.tokens.accessToken))
      .expect(200);
    expect(expenses.body.total).toBe(2);
  });

  async function register(email: string, name: string) {
    return (
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email, name, password: 'Password123!' })
        .expect(201)
    ).body as {
      user: { id: string; email: string; name: string };
      tokens: { accessToken: string; refreshToken: string };
    };
  }
});

function auth(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function cleanDatabase(prisma: PrismaService): Promise<void> {
  await prisma.refreshToken.deleteMany();
  await prisma.balanceCache.deleteMany();
  await prisma.settlement.deleteMany();
  await prisma.expenseSplit.deleteMany();
  await prisma.expense.deleteMany();
  await prisma.groupMember.deleteMany();
  await prisma.group.deleteMany();
  await prisma.user.deleteMany();
}

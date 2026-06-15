import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    // 1. Establish the connection pool using the environment variable
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    
    // 2. Wrap it inside Prisma's driver adapter
    const adapter = new PrismaPg(pool);
    
    // 3. Pass the adapter to the parent PrismaClient class constructor
    super({ adapter });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}

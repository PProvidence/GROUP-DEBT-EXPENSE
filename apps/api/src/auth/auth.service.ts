import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHmac, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { TokenPair } from './types';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService
  ) {}

  async register(dto: RegisterDto, userAgent?: string, ipAddress?: string) {
    const email = normalizeEmail(dto.email);
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('Email already registered.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email,
          name: dto.name.trim(),
          passwordHash
        }
      });

      await tx.groupMember.updateMany({
        where: {
          invitedEmail: email,
          userId: null,
          status: 'INVITED'
        },
        data: {
          userId: created.id,
          status: 'ACTIVE',
          joinedAt: new Date()
        }
      });

      return created;
    });

    return {
      user: sanitizeUser(user),
      tokens: await this.issueTokens(user.id, user.email, userAgent, ipAddress)
    };
  }

  async login(dto: LoginDto, userAgent?: string, ipAddress?: string) {
    const email = normalizeEmail(dto.email);
    const user = await this.prisma.user.findFirst({
      where: { email, deletedAt: null }
    });

    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    return {
      user: sanitizeUser(user),
      tokens: await this.issueTokens(user.id, user.email, userAgent, ipAddress)
    };
  }

  async refresh(refreshToken: string, userAgent?: string, ipAddress?: string) {
    const tokenHash = this.hashRefreshToken(refreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true }
    });

    if (!existing || existing.revokedAt || existing.expiresAt <= new Date() || existing.user.deletedAt) {
      throw new UnauthorizedException('Invalid refresh token.');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() }
      });

      return {
        user: sanitizeUser(existing.user),
        tokens: await this.issueTokens(existing.user.id, existing.user.email, userAgent, ipAddress, tx)
      };
    });
  }

  async logout(refreshToken: string): Promise<{ success: true }> {
    await this.prisma.refreshToken.updateMany({
      where: {
        tokenHash: this.hashRefreshToken(refreshToken),
        revokedAt: null
      },
      data: { revokedAt: new Date() }
    });

    return { success: true };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId }
    });

    return sanitizeUser(user);
  }

  private async issueTokens(
    userId: string,
    email: string,
    userAgent?: string,
    ipAddress?: string,
    tx?: Prisma.TransactionClient
  ): Promise<TokenPair> {
    const accessTtl = this.config.get<string>('JWT_ACCESS_TTL', '15m');
    const refreshTtlDays = Number(this.config.get<string>('JWT_REFRESH_TTL_DAYS', '30'));
    const refreshToken = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + refreshTtlDays * 24 * 60 * 60 * 1000);
    const client = tx ?? this.prisma;

    await client.refreshToken.create({
      data: {
        userId,
        tokenHash: this.hashRefreshToken(refreshToken),
        userAgent,
        ipAddress,
        expiresAt
      }
    });

    return {
      accessToken: await this.jwt.signAsync({ sub: userId, email }),
      refreshToken,
      expiresIn: accessTtl
    };
  }

  private hashRefreshToken(token: string): string {
    return createHmac('sha256', this.config.getOrThrow<string>('JWT_REFRESH_SECRET')).update(token).digest('hex');
  }
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function sanitizeUser<T extends { id: string; email: string; name: string; avatarUrl: string | null; createdAt: Date }>(
  user: T
) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt
  };
}

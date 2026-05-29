import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthUser } from '../auth/types';
import { BalancesService } from './balances.service';

@UseGuards(JwtAuthGuard)
@Controller('groups/:groupId/balances')
export class BalancesController {
  constructor(private readonly balancesService: BalancesService) {}

  @Get()
  getBalances(@CurrentUser() user: AuthUser, @Param('groupId') groupId: string) {
    return this.balancesService.getBalances(user.userId, groupId);
  }

  @Get('simplified')
  getSimplified(@CurrentUser() user: AuthUser, @Param('groupId') groupId: string) {
    return this.balancesService.getSimplifiedSettlements(user.userId, groupId);
  }
}

import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthUser } from '../auth/types';
import { PaginationDto } from '../common/pagination.dto';
import { CreateSettlementDto } from './dto/create-settlement.dto';
import { SettlementsService } from './settlements.service';

@UseGuards(JwtAuthGuard)
@Controller('groups/:groupId/settlements')
export class SettlementsController {
  constructor(private readonly settlementsService: SettlementsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Param('groupId') groupId: string, @Query() pagination: PaginationDto) {
    return this.settlementsService.list(user.userId, groupId, pagination);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Param('groupId') groupId: string, @Body() dto: CreateSettlementDto) {
    return this.settlementsService.create(user.userId, groupId, dto);
  }
}

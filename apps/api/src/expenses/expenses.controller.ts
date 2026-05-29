import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthUser } from '../auth/types';
import { PaginationDto } from '../common/pagination.dto';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { ExpensesService } from './expenses.service';

@UseGuards(JwtAuthGuard)
@Controller('groups/:groupId/expenses')
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Param('groupId') groupId: string, @Query() query: PaginationDto) {
    return this.expensesService.list(user.userId, groupId, query);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Param('groupId') groupId: string, @Body() dto: CreateExpenseDto) {
    return this.expensesService.create(user.userId, groupId, dto);
  }

  @Patch(':expenseId')
  update(
    @CurrentUser() user: AuthUser,
    @Param('groupId') groupId: string,
    @Param('expenseId') expenseId: string,
    @Body() dto: CreateExpenseDto
  ) {
    return this.expensesService.replace(user.userId, groupId, expenseId, dto);
  }

  @Delete(':expenseId')
  remove(@CurrentUser() user: AuthUser, @Param('groupId') groupId: string, @Param('expenseId') expenseId: string) {
    return this.expensesService.void(user.userId, groupId, expenseId);
  }
}

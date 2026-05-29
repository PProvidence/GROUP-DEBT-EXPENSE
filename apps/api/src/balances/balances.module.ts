import { Module } from '@nestjs/common';
import { GroupsModule } from '../groups/groups.module';
import { BalancesController } from './balances.controller';
import { BalancesService } from './balances.service';
import { LedgerService } from './ledger.service';

@Module({
  imports: [GroupsModule],
  controllers: [BalancesController],
  providers: [BalancesService, LedgerService],
  exports: [LedgerService]
})
export class BalancesModule {}

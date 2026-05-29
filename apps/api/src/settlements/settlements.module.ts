import { Module } from '@nestjs/common';
import { BalancesModule } from '../balances/balances.module';
import { GroupsModule } from '../groups/groups.module';
import { SettlementsController } from './settlements.controller';
import { SettlementsService } from './settlements.service';

@Module({
  imports: [GroupsModule, BalancesModule],
  controllers: [SettlementsController],
  providers: [SettlementsService]
})
export class SettlementsModule {}

import { Module } from '@nestjs/common';
import { GroupsController } from './groups.controller';
import { GroupsService } from './groups.service';
import { GroupAccessService } from './group-access.service';

@Module({
  controllers: [GroupsController],
  providers: [GroupsService, GroupAccessService],
  exports: [GroupAccessService]
})
export class GroupsModule {}

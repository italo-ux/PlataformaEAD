import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { StudentProgressController } from './student-progress.controller';
import { StudentProgressService } from './student-progress.service';

@Module({
  controllers: [DashboardController, StudentProgressController],
  providers: [DashboardService, StudentProgressService],
})
export class DashboardModule {}

import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthenticatedUser } from '../auth/authenticated-user.interface';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UserRole } from '../auth/user-role.enum';
import { StudentProgressService } from './student-progress.service';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class StudentProgressController {
  constructor(private readonly progress: StudentProgressService) {}

  @Get('aluno/conquistas')
  @Roles(UserRole.ALUNO, UserRole.FUNCIONARIO)
  achievements(
    @Req() req: Request & { user: AuthenticatedUser },
    @Query('filter') filter?: string,
  ) {
    return this.progress.getAchievements(req.user.userId, filter);
  }

  @Get('admin/ranking')
  @Roles(UserRole.ADMIN)
  ranking() {
    return this.progress.getRanking();
  }
}

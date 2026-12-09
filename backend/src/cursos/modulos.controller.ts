import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';
import { Request } from 'express';
import { AuthenticatedUser } from '../auth/authenticated-user.interface';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../auth/user-role.enum';
import { ModulosService } from './modulos.service';
import { CursosService } from './cursos.service';

type Session = Request & { user: AuthenticatedUser };
class ModuleTitle {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 255)
  titulo!: string;
}
class ModuleOrder {
  @IsArray() @ArrayUnique() @IsUUID('4', { each: true }) modulo_ids!: string[];
}

@Controller('cursos/:cursoId/modulos')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.PROFESSOR)
export class ModulosController {
  constructor(
    private readonly modules: ModulosService,
    private readonly courses: CursosService,
  ) {}

  @Get()
  @Roles(
    UserRole.ADMIN,
    UserRole.PROFESSOR,
    UserRole.ALUNO,
    UserRole.FUNCIONARIO,
  )
  async list(@Param('cursoId', ParseUUIDPipe) id: string, @Req() req: Session) {
    await this.courses.findOne(id, req.user);
    return this.modules.list(id);
  }

  @Post()
  create(
    @Param('cursoId', ParseUUIDPipe) id: string,
    @Body() body: ModuleTitle,
    @Req() req: Session,
  ) {
    return this.modules.create(id, body.titulo, req.user);
  }

  @Patch('ordem')
  @HttpCode(204)
  reorder(
    @Param('cursoId', ParseUUIDPipe) id: string,
    @Body() body: ModuleOrder,
    @Req() req: Session,
  ) {
    return this.modules.reorder(id, body.modulo_ids, req.user);
  }

  @Patch(':moduloId')
  rename(
    @Param('cursoId', ParseUUIDPipe) id: string,
    @Param('moduloId', ParseUUIDPipe) moduleId: string,
    @Body() body: ModuleTitle,
    @Req() req: Session,
  ) {
    return this.modules.update(id, moduleId, body.titulo, req.user);
  }

  @Patch(':moduloId/aulas/:aulaId')
  @HttpCode(204)
  move(
    @Param('cursoId', ParseUUIDPipe) id: string,
    @Param('moduloId', ParseUUIDPipe) moduleId: string,
    @Param('aulaId', ParseUUIDPipe) lessonId: string,
    @Req() req: Session,
  ) {
    return this.modules.moveLesson(id, moduleId, lessonId, req.user);
  }

  @Delete(':moduloId')
  @HttpCode(204)
  remove(
    @Param('cursoId', ParseUUIDPipe) id: string,
    @Param('moduloId', ParseUUIDPipe) moduleId: string,
    @Req() req: Session,
  ) {
    return this.modules.remove(id, moduleId, req.user);
  }
}

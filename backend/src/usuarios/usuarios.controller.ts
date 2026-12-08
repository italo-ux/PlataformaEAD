import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Get,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { AuthenticatedUser } from '../auth/authenticated-user.interface';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UserRole } from '../auth/user-role.enum';
import { CreateManagedUserDto } from './dto/create-managed-user.dto';
import { ListUsuariosQueryDto } from './dto/list-usuarios-query.dto';
import {
  ConfirmPasswordDto,
  ChangePasswordDto,
  UpdateProfileDto,
} from './dto/update-profile.dto';
import { UsuariosService } from './usuarios.service';

@Controller('usuarios')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class UsuariosController {
  constructor(private readonly usuariosService: UsuariosService) {}

  @Get('me')
  @Roles(
    UserRole.ALUNO,
    UserRole.PROFESSOR,
    UserRole.ADMIN,
    UserRole.FUNCIONARIO,
  )
  findMe(@Req() request: Request & { user: AuthenticatedUser }) {
    return this.usuariosService.findMe(request.user.userId);
  }

  @Delete('me')
  @HttpCode(204)
  @Roles(
    UserRole.ALUNO,
    UserRole.PROFESSOR,
    UserRole.ADMIN,
    UserRole.FUNCIONARIO,
  )
  deleteMe(
    @Req() request: Request & { user: AuthenticatedUser },
    @Body() body: ConfirmPasswordDto,
  ) {
    return this.usuariosService.deleteMe(
      request.user.userId,
      body.currentPassword,
    );
  }

  @Patch('me')
  @Roles(
    UserRole.ALUNO,
    UserRole.PROFESSOR,
    UserRole.ADMIN,
    UserRole.FUNCIONARIO,
  )
  updateMe(
    @Req() request: Request & { user: AuthenticatedUser },
    @Body() body: UpdateProfileDto,
  ) {
    return this.usuariosService.updateProfile(request.user.userId, body);
  }

  @Patch('me/password')
  @Roles(
    UserRole.ALUNO,
    UserRole.PROFESSOR,
    UserRole.ADMIN,
    UserRole.FUNCIONARIO,
  )
  changeMyPassword(
    @Req() request: Request & { user: AuthenticatedUser },
    @Body() body: ChangePasswordDto,
  ) {
    return this.usuariosService.changePassword(
      request.user.userId,
      body.currentPassword,
      body.newPassword,
    );
  }

  @Post()
  createManagedUser(@Body() body: CreateManagedUserDto) {
    return this.usuariosService.createManagedUser(body);
  }

  @Get()
  findAll(@Query() query: ListUsuariosQueryDto) {
    return this.usuariosService.findAll(query.page, query.limit);
  }
}

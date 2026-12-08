import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { QueryFailedError, Repository } from 'typeorm';
import { UserRole } from '../auth/user-role.enum';
import { User } from '../auth/user.entity';
import { CreateManagedUserDto } from './dto/create-managed-user.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

export interface AdminUserSummary {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  is_verified: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  cpf: string;
  phone: string | null;
  role: UserRole;
  mustChangeEmail: boolean;
  mustChangePassword: boolean;
  avatarColor: string | null;
  avatarIcon: string | null;
}

@Injectable()
export class UsuariosService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  private toProfile(user: User): UserProfile {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      cpf: user.cpf,
      phone: user.phone,
      role: user.role,
      mustChangeEmail: user.must_change_email,
      mustChangePassword: user.must_change_password,
      avatarColor: user.avatar_color,
      avatarIcon: user.avatar_icon,
    };
  }

  private async requireUser(userId: string) {
    const user = await this.userRepository.findOneBy({ id: userId });
    if (!user) throw new NotFoundException('Usuário não encontrado');
    return user;
  }

  private rethrowConflict(error: unknown): never {
    if (
      error instanceof QueryFailedError &&
      (error.driverError as { code?: string }).code === '23505'
    ) {
      throw new ConflictException('Este e-mail já está cadastrado.');
    }
    throw error;
  }

  async findMe(userId: string) {
    return this.toProfile(await this.requireUser(userId));
  }

  async deleteMe(userId: string, currentPassword: string) {
    await this.userRepository.manager.transaction(
      'READ COMMITTED',
      async (manager) => {
        const users = manager.getRepository(User);
        const user = await users.findOne({
          where: { id: userId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!user) throw new NotFoundException('Usuário não encontrado');
        if (!(await bcrypt.compare(currentPassword, user.password_hash))) {
          throw new BadRequestException('Senha atual inválida.');
        }
        if (user.role === UserRole.ADMIN) {
          // Serialize the check so concurrent deletions leave a verified administrator.
          await manager.query(
            "SELECT pg_advisory_xact_lock(hashtext('usuarios.delete-admin'))",
          );
          const remaining = await users
            .createQueryBuilder('u')
            .where('u.role = :role AND u.is_verified AND u.id <> :id', {
              role: UserRole.ADMIN,
              id: user.id,
            })
            .getCount();
          if (!remaining) {
            throw new ConflictException(
              'É necessário outro administrador ativo antes de apagar sua conta.',
            );
          }
        }

        await manager.query(
          'UPDATE cursos SET id_instrutor = NULL WHERE id_instrutor = $1',
          [userId],
        );
        await manager.query(
          'UPDATE aulas SET id_instrutor = NULL WHERE id_instrutor = $1',
          [userId],
        );
        await manager.query(
          'DELETE FROM certificados USING matricula WHERE certificados.id_matricula = matricula.id AND matricula.id_usuario = $1',
          [userId],
        );
        for (const table of [
          'avaliacao_curso',
          'usuario_conquista',
          'usuario_trilha',
          'usuario_curso',
          'matricula',
        ]) {
          await manager.query(`DELETE FROM ${table} WHERE id_usuario = $1`, [
            userId,
          ]);
        }
        await users.delete(userId);
      },
    );
  }

  async updateProfile(
    userId: string,
    profile: UpdateProfileDto & { avatar_color?: string; avatar_icon?: string },
  ) {
    const user = await this.requireUser(userId);
    if (profile.name !== undefined) user.name = profile.name;
    if (profile.cpf !== undefined) user.cpf = profile.cpf;
    if (profile.phone !== undefined) user.phone = profile.phone;
    if (profile.avatar_color !== undefined)
      user.avatar_color = profile.avatar_color;
    if (profile.avatar_icon !== undefined)
      user.avatar_icon = profile.avatar_icon;
    if (profile.email !== undefined) {
      const nextEmail = profile.email.toLowerCase();
      if (nextEmail !== user.email) {
        user.email = nextEmail;
        user.must_change_email = false;
      }
    }

    try {
      return this.toProfile(await this.userRepository.save(user));
    } catch (error) {
      this.rethrowConflict(error);
    }
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    const user = await this.requireUser(userId);
    if (!(await bcrypt.compare(currentPassword, user.password_hash))) {
      throw new UnauthorizedException('Senha atual inválida');
    }

    user.password_hash = await bcrypt.hash(newPassword, 10);
    user.must_change_password = false;
    return this.toProfile(await this.userRepository.save(user));
  }

  async createManagedUser(input: CreateManagedUserDto) {
    const user = this.userRepository.create({
      name: input.name,
      email: input.email.toLowerCase(),
      password_hash: await bcrypt.hash(input.password, 10),
      cpf: input.cpf,
      role: input.role,
      is_verified: true,
      verification_code: null,
      must_change_email: false,
      must_change_password: true,
    });

    try {
      const saved = await this.userRepository.save(user);
      return {
        id: saved.id,
        name: saved.name,
        email: saved.email,
        role: saved.role,
        is_verified: saved.is_verified,
      };
    } catch (error) {
      this.rethrowConflict(error);
    }
  }

  async findAll(page: number, limit: number) {
    const [users, total] = await this.userRepository.findAndCount({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        is_verified: true,
      },
      order: { name: 'ASC', id: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const items: AdminUserSummary[] = users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      is_verified: user.is_verified,
    }));

    return { items, page, limit, total };
  }
}

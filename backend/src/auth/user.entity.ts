import { Entity, Column, PrimaryGeneratedColumn } from 'typeorm';
import { UserRole } from './user-role.enum';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'name' })
  name!: string;

  @Column({ unique: true })
  email!: string;

  @Column()
  password_hash!: string;

  @Column({ default: false })
  is_verified!: boolean;

  @Column({ type: 'varchar', nullable: true })
  verification_code!: string | null;

  @Column({ type: 'varchar', nullable: true })
  password_reset_code!: string | null;

  @Column({ type: 'timestamp', nullable: true })
  password_reset_expires_at!: Date | null;

  @Column({ nullable: true })
  cpf!: string;

  @Column({ name: 'celular', type: 'varchar', length: 11, nullable: true })
  phone!: string | null;

  @Column({
    name: 'foto_perfil',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  avatar!: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  avatar_color!: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  avatar_icon!: string | null;

  @Column({ default: false })
  must_change_email!: boolean;

  @Column({ default: false })
  must_change_password!: boolean;

  @Column({
    type: 'enum',
    enum: UserRole,
    enumName: 'user_role',
    default: UserRole.ALUNO,
  })
  role!: UserRole;
}

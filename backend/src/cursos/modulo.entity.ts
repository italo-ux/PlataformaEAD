import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Curso } from './curso.entity';

@Entity('modulos')
export class Modulo {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column('uuid') id_curso!: string;
  @ManyToOne(() => Curso)
  @JoinColumn({ name: 'id_curso' })
  curso!: Curso;
  @Column() titulo!: string;
  @Column() ordem!: number;
}

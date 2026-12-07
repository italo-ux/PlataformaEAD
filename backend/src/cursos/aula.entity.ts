import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  OneToOne,
} from 'typeorm';
import { Curso } from './curso.entity';
import { Questionario } from './questionario.entity';
import { AulaPdf } from './aula-pdf.entity';

export enum AulaTipo {
  VIDEO = 'video',
  PDF = 'pdf',
  LINK = 'link',
  IMAGEM = 'imagem',
  QUESTIONARIO = 'questionario',
}

@Entity('aulas')
export class Aula {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'id_curso' })
  id_curso!: string;
  @Column('uuid')
  id_modulo!: string;

  @ManyToOne(() => Curso, (curso) => curso.aulas, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'id_curso' })
  curso!: Curso;

  @Column({ type: 'uuid', nullable: true })
  id_instrutor!: string | null;

  @Column({ type: 'varchar', length: 255 })
  titulo!: string;

  @Column({ type: 'text', nullable: true })
  descricao!: string | null;

  @Column({
    type: 'enum',
    enum: AulaTipo,
    enumName: 'aula_tipo',
    default: AulaTipo.VIDEO,
  })
  tipo!: AulaTipo;

  @Column({ type: 'varchar', length: 500, nullable: true })
  url_video!: string | null;

  @Column({ type: 'integer', nullable: true })
  duracao_minutos!: number | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  youtube_video_id!: string | null;

  @Column({ type: 'integer', nullable: true })
  duracao_segundos!: number | null;

  @Column({ type: 'boolean', nullable: true })
  youtube_embeddable!: boolean | null;

  @Column({ type: 'timestamptz', nullable: true })
  youtube_validado_em!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  youtube_proxima_validacao_em!: Date | null;

  @Column({ type: 'integer' })
  ordem!: number;

  @OneToOne(() => Questionario, (questionario) => questionario.aula)
  questionario!: Questionario | null;

  @OneToOne(() => AulaPdf, (pdf) => pdf.aula)
  pdf_anexo!: AulaPdf | null;
}

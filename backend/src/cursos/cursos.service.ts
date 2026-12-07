import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { AuthenticatedUser } from '../auth/authenticated-user.interface';
import { UserRole } from '../auth/user-role.enum';
import { Matricula } from '../jornada/matricula.entity';
import { ProgressoAula } from '../jornada/progresso-aula.entity';
import {
  trimWatchedRanges,
  updateLessonCoverage,
  watchedSeconds,
} from '../jornada/progress-policy';
import { Aula, AulaTipo } from './aula.entity';
import { Curso, CursoStatus } from './curso.entity';
import { CreateCursoDto } from './dto/create-curso.dto';
import { UpdateCursoDto } from './dto/update-curso.dto';
import { extractYoutubeVideoId } from './youtube-video.util';
import { TrilhaCurso } from '../trilhas/trilha-curso.entity';
import { Certificado } from '../certificados/certificado.entity';
import { CertificateIssuanceService } from '../certificados/certificate-issuance.service';
import { CertificateTemplate } from '../certificados/certificate-template.entity';
import {
  CourseVideoAvailability,
  YoutubeVideoValidationService,
} from './youtube-video-validation.service';

export type CursoComDisponibilidade = Curso & {
  conteudo_indisponivel: boolean;
  validacao_pendente: boolean;
  status_conteudo: 'disponivel' | 'indisponivel' | 'validacao_pendente';
  videos_indisponiveis: Array<{ id: string; titulo: string }>;
};

@Injectable()
export class CursosService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Curso)
    private readonly cursosRepository: Repository<Curso>,
    @InjectRepository(Aula)
    private readonly aulasRepository: Repository<Aula>,
    @InjectRepository(Matricula)
    private readonly matriculasRepository: Repository<Matricula>,
    private readonly youtubeValidation: YoutubeVideoValidationService,
    private readonly certificateIssuance: CertificateIssuanceService,
  ) {}

  async create(createCursoDto: CreateCursoDto, actor: AuthenticatedUser) {
    await this.assertCertificateTemplate(createCursoDto.certificado_id);
    const curso = this.cursosRepository.create({
      ...createCursoDto,
      id_instrutor: actor.userId,
    });
    return this.cursosRepository.save(curso);
  }

  async findAll(actor?: AuthenticatedUser) {
    const where =
      (actor?.role === UserRole.ALUNO || actor?.role === UserRole.FUNCIONARIO)
        ? { status: CursoStatus.PUBLICADO }
        : actor?.role === UserRole.PROFESSOR
          ? [{ status: CursoStatus.PUBLICADO }, { id_instrutor: actor.userId }]
          : undefined;
    const courses = await this.cursosRepository.find({
      where,
      order: { nome: 'ASC' },
    });
    if (!actor) return courses;

    return this.visibleCourses(courses, actor);
  }

  async findOne(id: string, actor?: AuthenticatedUser) {
    const learner = actor?.role === UserRole.ALUNO || actor?.role === UserRole.FUNCIONARIO;
    const enrolled = learner && actor
      ? await this.matriculasRepository.existsBy({ id_usuario: actor.userId, id_curso: id })
      : false;
    const curso = await this.cursosRepository.findOneBy(
      learner && !enrolled
        ? { id, status: CursoStatus.PUBLICADO }
        : actor?.role === UserRole.PROFESSOR
          ? [
              { id, status: CursoStatus.PUBLICADO },
              { id, id_instrutor: actor.userId },
            ]
          : { id },
    );

    const hiddenFromActor =
      learner
        ? enrolled ? curso?.status === CursoStatus.RASCUNHO : curso?.status !== CursoStatus.PUBLICADO
        : actor?.role === UserRole.PROFESSOR
          ? curso?.status === CursoStatus.RASCUNHO &&
            curso.id_instrutor !== actor.userId
          : false;
    if (!curso || hiddenFromActor) {
      throw new NotFoundException('Curso não encontrado');
    }

    if (!actor) return curso;
    if (enrolled && curso.status === CursoStatus.ARQUIVADO) return curso;
    const checked = await this.visibleCourses([curso], actor);
    if (checked.length === 0) {
      throw new NotFoundException('Curso não encontrado');
    }
    return checked[0];
  }

  async findVisibleByIds(ids: string[], actor?: AuthenticatedUser) {
    if (ids.length === 0) return [];
    const courses = await this.cursosRepository.find({
      where: { id: In(ids) },
    });
    return actor ? this.visibleCourses(courses, actor) : courses;
  }

  async archive(id: string, actor: AuthenticatedUser) {
    const curso = await this.findManageable(id, actor);
    if (curso.status !== CursoStatus.PUBLICADO) throw new ConflictException('Apenas cursos publicados podem ser arquivados.');
    curso.status = CursoStatus.ARQUIVADO;
    return this.cursosRepository.save(curso);
  }

  async unarchive(id: string, actor: AuthenticatedUser) {
    const curso = await this.findManageable(id, actor);
    if (curso.status !== CursoStatus.ARQUIVADO) throw new ConflictException('Este curso não está arquivado.');
    curso.status = CursoStatus.PUBLICADO;
    return this.cursosRepository.save(curso);
  }

  async findManageable(id: string, actor: AuthenticatedUser) {
    const curso = await this.findOne(id);
    if (actor.role !== UserRole.ADMIN && (actor.role !== UserRole.PROFESSOR || curso.id_instrutor !== actor.userId)) {
      throw new ForbiddenException('Você não pode gerenciar este curso');
    }
    return curso;
  }

  async validateLessonVideo(
    courseId: string,
    lessonId: string,
    actor: AuthenticatedUser,
  ) {
    await this.findOne(courseId, actor);
    return this.youtubeValidation.scheduleLessonValidation(courseId, lessonId);
  }

  async publish(id: string, actor: AuthenticatedUser) {
    const curso = await this.findManageable(id, actor);
    return this.dataSource.transaction(async (manager) => {
      const lockedCourse = await manager
        .getRepository(Curso)
        .createQueryBuilder('curso')
        .setLock('pessimistic_write')
        .where('curso.id = :id', { id })
        .getOne();
      if (!lockedCourse) throw new NotFoundException('Curso não encontrado');
      if (lockedCourse.status !== CursoStatus.RASCUNHO) throw new ConflictException('Somente cursos em rascunho podem ser publicados.');

      const lessons = await manager.getRepository(Aula).find({
        where: { curso: { id } },
        relations: {
          questionario: { perguntas: { alternativas: true } },
          pdf_anexo: true,
        },
        order: { ordem: 'ASC' },
      });
      if (
        !curso.carga_horaria ||
        curso.carga_horaria <= 0 ||
        lessons.length === 0
      ) {
        throw new ConflictException(
          'Informe uma carga horária positiva e cadastre ao menos uma aula antes de publicar.',
        );
      }
      const preparedLessons = lessons.map((lesson) => {
        if (lesson.tipo === AulaTipo.QUESTIONARIO) {
          if (
            !lesson.questionario ||
            lesson.questionario.perguntas.length === 0
          ) {
            throw new ConflictException(
              `Cadastre ao menos uma pergunta no questionário "${lesson.titulo}" antes de publicar.`,
            );
          }
          return { lesson, videoId: null };
        }
        if (lesson.tipo === AulaTipo.PDF) {
          if (!lesson.pdf_anexo) {
            throw new ConflictException(
              `Anexe um PDF à aula "${lesson.titulo}" antes de publicar.`,
            );
          }
          return { lesson, videoId: null };
        }
        if (lesson.tipo === AulaTipo.LINK || lesson.tipo === AulaTipo.IMAGEM) {
          try {
            const url = new URL(lesson.url_video ?? '');
            if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
          } catch {
            throw new ConflictException(
              `Informe uma URL HTTP ou HTTPS válida para a aula "${lesson.titulo}" antes de publicar.`,
            );
          }
          return { lesson, videoId: null };
        }
        if (lesson.tipo !== AulaTipo.VIDEO) {
          throw new ConflictException(
            `O tipo da aula "${lesson.titulo}" ainda não está disponível.`,
          );
        }
        const videoId = extractYoutubeVideoId(lesson.url_video ?? '');
        if (
          !videoId ||
          !lesson.duracao_segundos ||
          lesson.duracao_segundos <= 0
        ) {
          throw new ConflictException(
            `Informe uma URL válida e a duração em segundos da aula "${lesson.titulo}" antes de publicar.`,
          );
        }
        return { lesson, videoId };
      });

      for (const { lesson, videoId } of preparedLessons) {
        if (!videoId) continue;
        const available = await this.youtubeValidation.validateVideo(videoId);
        lesson.youtube_video_id = videoId;
        lesson.youtube_embeddable = available;
        lesson.youtube_validado_em = new Date();
        lesson.youtube_proxima_validacao_em =
          this.youtubeValidation.nextValidationAt(lesson.youtube_validado_em);
        if (!available) {
          throw new ConflictException(
            `O vídeo da aula "${lesson.titulo}" foi removido, é privado ou não permite incorporação.`,
          );
        }
      }

      const empty = await manager.query(
        'SELECT titulo FROM modulos m WHERE id_curso=$1 AND NOT EXISTS (SELECT 1 FROM aulas WHERE id_modulo=m.id) LIMIT 1',
        [id],
      );
      if (empty.length)
        throw new ConflictException(
          'Adicione ao menos uma aula ao módulo ' + empty[0].titulo + '.',
        );
      const lessonRepository = manager.getRepository(Aula);
      for (const { lesson, videoId } of preparedLessons) {
        lesson.youtube_video_id = videoId;
        if (videoId)
          lesson.duracao_minutos = Math.ceil(lesson.duracao_segundos! / 60);
        if (videoId)
          await lessonRepository.update(lesson.id, {
            youtube_video_id: videoId,
            youtube_embeddable: lesson.youtube_embeddable,
            youtube_validado_em: lesson.youtube_validado_em,
            youtube_proxima_validacao_em: lesson.youtube_proxima_validacao_em,
            duracao_minutos: lesson.duracao_minutos,
          });
      }
      await this.revalidateIncompleteEnrollments(manager, id, lessons);

      lockedCourse.status = CursoStatus.PUBLICADO;
      lockedCourse.publicado_em = new Date();
      return manager.save(lockedCourse);
    });
  }

  private async revalidateIncompleteEnrollments(
    manager: import('typeorm').EntityManager,
    courseId: string,
    lessons: Aula[],
  ) {
    const enrollments = await manager.getRepository(Matricula).find({
      where: { id_curso: courseId, conclusao: false },
      relations: { aulas: true, usuario: true, curso: true },
    });
    const durationByLesson = new Map(
      lessons.map((lesson) => [lesson.id, lesson.duracao_segundos!]),
    );
    for (const enrollment of enrollments) {
      const progress = [...enrollment.aulas].sort(
        (left, right) => left.ordem_snapshot - right.ordem_snapshot,
      );
      for (const item of progress) {
        const duration = durationByLesson.get(item.id_aula);
        if (!duration) continue;
        item.intervalos_assistidos = trimWatchedRanges(
          item.intervalos_assistidos ?? [],
          duration,
        );
        const uniqueSeconds = updateLessonCoverage(item, duration);
        item.tempo_reproducao_validado_segundos = uniqueSeconds / 2;
        item.posicao_segundos = Math.min(item.posicao_segundos, duration);
      }
      if (progress.length > 0) {
        await manager.save(ProgressoAula, progress);
      }
      const allCompleted =
        progress.length > 0 && progress.every((item) => item.concluida);
      enrollment.progresso = allCompleted
        ? 100
        : progress.length > 0
          ? Math.round(
              progress.reduce(
                (total, item) => total + Number(item.percentual),
                0,
              ) / progress.length,
            )
          : 0;
      enrollment.ultima_aula_id =
        progress.find((item) => !item.concluida)?.id_aula ??
        progress.at(-1)?.id_aula ??
        null;
      enrollment.segundos_estudados = Math.round(
        progress.reduce(
          (total, item) =>
            total + watchedSeconds(item.intervalos_assistidos ?? []),
          0,
        ),
      );
      if (allCompleted) {
        enrollment.conclusao = true;
        enrollment.concluido_em = new Date();
      }
      await manager.save(enrollment);
      if (
        enrollment.conclusao &&
        !(await manager.getRepository(Certificado).existsBy({
          id_matricula: enrollment.id,
        }))
      ) {
        await this.certificateIssuance.issue(manager, {
          enrollmentId: enrollment.id,
          studentName: enrollment.usuario.name,
          courseName: enrollment.curso.nome,
          courseHours: enrollment.curso.carga_horaria ?? 0,
            templateId: enrollment.curso.certificado_id,
          completedAt: enrollment.concluido_em!,
        });
      }
    }
  }

  async update(
    id: string,
    updateCursoDto: UpdateCursoDto,
    actor: AuthenticatedUser,
  ) {
    const curso = await this.findManageable(id, actor);
    if (curso.status === CursoStatus.PUBLICADO) {
      throw new ConflictException(
        'Cursos publicados não podem ser editados. Corrija somente URLs de vídeos indisponíveis.',
      );
    }
    await this.assertCertificateTemplate(updateCursoDto.certificado_id);
    const updatedCurso = this.cursosRepository.merge(curso, updateCursoDto);
    return this.cursosRepository.save(updatedCurso);
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const curso = await this.findManageable(id, actor);
    if (curso.status === CursoStatus.PUBLICADO) {
      throw new ConflictException(
        'Cursos publicados não podem ser excluídos. Corrija somente URLs de vídeos indisponíveis.',
      );
    }
    if (await this.hasEnrollments(id)) {
      throw new ConflictException(
        'Cursos com matrículas não podem ser excluídos.',
      );
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(TrilhaCurso, { id_curso: id });
      await manager
        .createQueryBuilder()
        .delete()
        .from(Aula)
        .where('"id_curso" = :id', { id })
        .execute();
      await manager.remove(Curso, curso);
    });
  }

  hasEnrollments(courseId: string) {
    return this.matriculasRepository.existsBy({ id_curso: courseId });
  }

  private async assertCertificateTemplate(templateId?: string | null) {
    if (templateId && !(await this.dataSource.getRepository(CertificateTemplate).existsBy({ id: templateId }))) {
      throw new NotFoundException('Modelo de certificado não encontrado.');
    }
  }

  private async visibleCourses(courses: Curso[], actor: AuthenticatedUser) {
    const accessible = courses.filter((course) =>
      (actor.role === UserRole.ALUNO || actor.role === UserRole.FUNCIONARIO)
        ? course.status === CursoStatus.PUBLICADO &&
          !(actor.role === UserRole.ALUNO && course.publico_alvo === 'funcionarios') &&
          (course.disponibilidade_dias == null ||
            (course.publicado_em != null &&
              new Date(course.publicado_em).getTime() + course.disponibilidade_dias * 86400000 > Date.now()))
        : actor.role === UserRole.PROFESSOR
          ? course.status === CursoStatus.PUBLICADO ||
            course.id_instrutor === actor.userId
          : true,
    );
    const publishedIds = accessible
      .filter((course) => course.status === CursoStatus.PUBLICADO)
      .map((course) => course.id);
    const availabilityByCourse =
      await this.youtubeValidation.getCachedAvailability(publishedIds);
    const checked = accessible.map((course): CursoComDisponibilidade => {
      const availability: CourseVideoAvailability = availabilityByCourse.get(
        course.id,
      ) ?? {
        available: true,
        pendingValidation: false,
        unavailableLessons: [],
      };
      const contentStatus: CursoComDisponibilidade['status_conteudo'] =
        availability.pendingValidation
          ? 'validacao_pendente'
          : availability.available
            ? 'disponivel'
            : 'indisponivel';
      return Object.assign(course, {
        conteudo_indisponivel: !availability.available,
        validacao_pendente: availability.pendingValidation,
        status_conteudo: contentStatus,
        videos_indisponiveis: availability.unavailableLessons,
      });
    });
    return (actor.role === UserRole.ALUNO || actor.role === UserRole.FUNCIONARIO)
      ? checked.filter((course) => !course.conteudo_indisponivel)
      : checked;
  }
}

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { AuthenticatedUser } from '../auth/authenticated-user.interface';
import { UserRole } from '../auth/user-role.enum';
import { Curso, CursoStatus } from './curso.entity';
import { Modulo } from './modulo.entity';
import { Matricula } from '../jornada/matricula.entity';

export async function lockEditableCourse(
  manager: EntityManager,
  id: string,
  actor: AuthenticatedUser,
) {
  const course = await manager.findOne(Curso, {
    where: { id },
    loadEagerRelations: false,
    lock: { mode: 'pessimistic_write' },
  });
  if (!course) throw new NotFoundException('Curso não encontrado.');
  if (actor.role !== UserRole.ADMIN && course.id_instrutor !== actor.userId)
    throw new ForbiddenException('Você não pode gerenciar este curso.');
  if (
    course.status !== CursoStatus.RASCUNHO ||
    (await manager.existsBy(Matricula, { id_curso: id }))
  )
    throw new ConflictException(
      'A estrutura só pode ser alterada em rascunhos sem matrículas.',
    );
  return course;
}

export async function normalizeLessons(
  manager: EntityManager,
  courseId: string,
) {
  await manager.query(
    `WITH ordered AS (
    SELECT a.id, row_number() OVER (ORDER BY m.ordem, a.ordem, a.id) AS position
    FROM aulas a JOIN modulos m ON m.id = a.id_modulo WHERE a.id_curso = $1
  ) UPDATE aulas a SET ordem = ordered.position FROM ordered
    WHERE a.id = ordered.id AND a.ordem <> ordered.position`,
    [courseId],
  );
}

@Injectable()
export class ModulosService {
  constructor(private readonly db: DataSource) {}

  list(id: string) {
    return this.db.manager.find(Modulo, {
      where: { id_curso: id },
      order: { ordem: 'ASC' },
    });
  }

  private edit<T>(
    id: string,
    actor: AuthenticatedUser,
    work: (manager: EntityManager, modules: Modulo[]) => Promise<T>,
  ) {
    return this.db.transaction(async (manager) => {
      await lockEditableCourse(manager, id, actor);
      const modules = await manager.find(Modulo, {
        where: { id_curso: id },
        order: { ordem: 'ASC' },
      });
      return work(manager, modules);
    });
  }

  create(id: string, titulo: string, actor: AuthenticatedUser) {
    return this.edit(id, actor, (manager, modules) =>
      manager.save(Modulo, {
        titulo,
        id_curso: id,
        ordem: (modules.at(-1)?.ordem ?? 0) + 1,
      }),
    );
  }

  update(
    id: string,
    moduleId: string,
    titulo: string,
    actor: AuthenticatedUser,
  ) {
    return this.edit(id, actor, async (manager, modules) => {
      const module = modules.find((m) => m.id === moduleId);
      if (!module) throw new NotFoundException('Módulo não encontrado.');
      return manager.save(Modulo, { ...module, titulo });
    });
  }

  reorder(id: string, ids: string[], actor: AuthenticatedUser) {
    return this.edit(id, actor, async (manager, modules) => {
      if (
        ids.length !== modules.length ||
        modules.some((m) => !ids.includes(m.id))
      )
        throw new BadRequestException(
          'Informe todos os módulos uma única vez.',
        );
      for (const [index, moduleId] of ids.entries())
        await manager.update(Modulo, moduleId, { ordem: index + 1 });
      await normalizeLessons(manager, id);
    });
  }

  remove(id: string, moduleId: string, actor: AuthenticatedUser) {
    return this.edit(id, actor, async (manager, modules) => {
      if (!modules.some((m) => m.id === moduleId))
        throw new NotFoundException('Módulo não encontrado.');
      if (modules.length === 1)
        throw new ConflictException('O curso precisa de pelo menos um módulo.');
      if (
        (
          await manager.query(
            'SELECT 1 FROM aulas WHERE id_modulo=$1 LIMIT 1',
            [moduleId],
          )
        ).length
      )
        throw new ConflictException(
          'Mova ou exclua as aulas antes de excluir o módulo.',
        );
      await manager.delete(Modulo, moduleId);
    });
  }

  moveLesson(
    id: string,
    moduleId: string,
    lessonId: string,
    actor: AuthenticatedUser,
  ) {
    return this.edit(id, actor, async (manager, modules) => {
      if (!modules.some((m) => m.id === moduleId))
        throw new NotFoundException('Módulo não encontrado.');
      const [rows] = await manager.query(
        `UPDATE aulas SET id_modulo=$2,
        ordem=(SELECT COALESCE(max(ordem),0)+1 FROM aulas WHERE id_curso=$1)
        WHERE id_curso=$1 AND id=$3 RETURNING id`,
        [id, moduleId, lessonId],
      );
      if (!rows.length) throw new NotFoundException('Aula não encontrada.');
      await normalizeLessons(manager, id);
    });
  }
}

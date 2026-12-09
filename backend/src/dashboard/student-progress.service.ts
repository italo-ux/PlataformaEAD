import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

type ProgressRow = {
  id: string;
  name: string;
  completed: number;
  trails: number;
  certificates: number;
};

@Injectable()
export class StudentProgressService {
  constructor(private readonly database: DataSource) {}

  private async progress(userId?: string): Promise<ProgressRow[]> {
    const rows: Array<{
      id: string;
      name: string;
      completed: string;
      trails: string;
      certificates: string;
    }> = await this.database.query(
      `
      SELECT u.id, u.name,
        (SELECT COUNT(*) FROM matricula m WHERE m.id_usuario = u.id AND m.conclusao) AS completed,
        (SELECT COUNT(*) FROM certificados c JOIN matricula m ON m.id = c.id_matricula WHERE m.id_usuario = u.id AND c.status = 'valido') AS certificates,
        (SELECT COUNT(*) FROM trilhas t WHERE EXISTS (SELECT 1 FROM trilha_curso tc WHERE tc.id_trilha = t.id)
          AND NOT EXISTS (SELECT 1 FROM trilha_curso tc WHERE tc.id_trilha = t.id
            AND NOT EXISTS (SELECT 1 FROM matricula m WHERE m.id_usuario = u.id AND m.id_curso = tc.id_curso AND m.conclusao))) AS trails
      FROM users u WHERE u.role IN ('aluno', 'funcionario') AND ($1::uuid IS NULL OR u.id = $1::uuid)
    `,
      [userId ?? null],
    );
    return rows.map((r) => ({
      ...r,
      completed: Number(r.completed),
      trails: Number(r.trails),
      certificates: Number(r.certificates),
    }));
  }

  private achievements(
    row: ProgressRow,
    dates?: { first: Date | null; tenth: Date | null; trail: Date | null },
  ) {
    return [
      {
        id: '1',
        title: 'Primeiro Passo',
        description: 'Concluiu seu primeiro curso na plataforma',
        unlockCondition: 'Concluir 1 curso',
        icon: 'GraduationCap',
        current: row.completed,
        target: 1,
        date: dates?.first,
      },
      {
        id: '6',
        title: 'Especialista',
        description: 'Concluiu 10 cursos',
        unlockCondition: 'Concluir 10 cursos',
        icon: 'Target',
        current: row.completed,
        target: 10,
        date: dates?.tenth,
      },
      {
        id: '10',
        title: 'Trilheiro',
        description: 'Concluiu uma trilha completa de aprendizagem',
        unlockCondition: 'Concluir 1 trilha',
        icon: 'Map',
        current: row.trails,
        target: 1,
        date: dates?.trail,
      },
    ].map(({ current, target, date, ...achievement }) => ({
      ...achievement,
      status:
        current >= target
          ? 'conquistada'
          : current > 0
            ? 'em_progresso'
            : 'bloqueada',
      progress: { current: Math.min(current, target), target },
      acquiredAt: current >= target ? (date ?? null) : null,
    }));
  }

  async getAchievements(userId: string, filter?: string) {
    const [row] = await this.progress(userId);
    const [dates] = await this.database.query(
      `
      WITH completed AS (
        SELECT id_curso, concluido_em FROM matricula WHERE id_usuario = $1 AND conclusao
      ), completed_trails AS (
        SELECT tc.id_trilha, CASE WHEN COUNT(*) = COUNT(c.concluido_em) THEN MAX(c.concluido_em) END AS completed_at
        FROM trilha_curso tc JOIN completed c ON c.id_curso = tc.id_curso
        GROUP BY tc.id_trilha
        HAVING COUNT(*) = (SELECT COUNT(*) FROM trilha_curso all_courses WHERE all_courses.id_trilha = tc.id_trilha)
      )
      SELECT
        CASE WHEN NOT EXISTS (SELECT 1 FROM completed WHERE concluido_em IS NULL)
          THEN (SELECT concluido_em FROM completed ORDER BY concluido_em OFFSET 0 LIMIT 1) END AS first,
        CASE WHEN NOT EXISTS (SELECT 1 FROM completed WHERE concluido_em IS NULL)
          THEN (SELECT concluido_em FROM completed ORDER BY concluido_em OFFSET 9 LIMIT 1) END AS tenth,
        CASE WHEN NOT EXISTS (SELECT 1 FROM completed_trails WHERE completed_at IS NULL)
          THEN (SELECT MIN(completed_at) FROM completed_trails) END AS trail
    `,
      [userId],
    );
    const achievements = this.achievements(
      row ?? { id: userId, name: '', completed: 0, trails: 0, certificates: 0 },
      dates,
    );
    return {
      achievements:
        !filter || filter === 'todas'
          ? achievements
          : achievements.filter(
              (a) =>
                a.status ===
                ({ conquistadas: 'conquistada', bloqueadas: 'bloqueada' }[
                  filter
                ] ?? filter),
            ),
      stats: {
        total: achievements.length,
        conquered: achievements.filter((a) => a.status === 'conquistada')
          .length,
        locked: achievements.filter((a) => a.status === 'bloqueada').length,
      },
    };
  }

  async getRanking() {
    const rows = await this.progress();
    return rows
      .map((row) => ({
        userId: row.id,
        name: row.name,
        completedCoursesCount: row.completed,
        certificatesCount: row.certificates,
        achievementsCount: this.achievements(row).filter(
          (a) => a.status === 'conquistada',
        ).length,
      }))
      .sort(
        (a, b) =>
          b.achievementsCount - a.achievementsCount ||
          b.completedCoursesCount - a.completedCoursesCount ||
          a.name.localeCompare(b.name, 'pt-BR') ||
          a.userId.localeCompare(b.userId),
      )
      .map((row, index) => ({ ...row, position: index + 1 }));
  }
}

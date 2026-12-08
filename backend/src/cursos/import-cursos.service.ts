import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuthenticatedUser } from '../auth/authenticated-user.interface';
import { Aula, AulaTipo } from './aula.entity';
import { Curso, CursoStatus } from './curso.entity';
import { ImportCursosDto } from './dto/import-cursos.dto';
import { Modulo } from './modulo.entity';
import { extractYoutubeVideoId } from './youtube-video.util';

@Injectable()
export class ImportCursosService {
  constructor(private readonly dataSource: DataSource) {}

  async importar(input: ImportCursosDto, actor: AuthenticatedUser) {
    const totalLessons = input.cursos.reduce(
      (sum, course) =>
        sum +
        course.modulos.reduce(
          (count, module) => count + module.aulas.length,
          0,
        ),
      0,
    );
    if (totalLessons > 2000)
      throw new BadRequestException(
        'O arquivo pode conter no máximo 2000 aulas.',
      );
    for (const [ci, curso] of input.cursos.entries()) {
      if (!curso.nome.trim())
        throw new BadRequestException(`Curso ${ci + 1}: informe o nome.`);
      for (const [mi, modulo] of curso.modulos.entries()) {
        if (!modulo.titulo.trim())
          throw new BadRequestException(
            `Curso ${ci + 1}, módulo ${mi + 1}: informe o título.`,
          );
        for (const [ai, aula] of modulo.aulas.entries()) {
          const label = `Curso ${ci + 1}, módulo ${mi + 1}, aula ${ai + 1}`;
          if (!aula.titulo.trim())
            throw new BadRequestException(`${label}: informe o título.`);
          if (aula.url && aula.url_video && aula.url !== aula.url_video)
            throw new BadRequestException(`${label}: informe apenas uma URL.`);
          const value = aula.url_video || aula.url || '';
          let url: URL;
          try {
            url = new URL(value);
          } catch {
            throw new BadRequestException(`${label}: informe uma URL válida.`);
          }
          if (!['http:', 'https:'].includes(url.protocol))
            throw new BadRequestException(
              `${label}: use uma URL HTTP ou HTTPS.`,
            );
          if (aula.tipo === 'video' && !extractYoutubeVideoId(value))
            throw new BadRequestException(
              `${label}: informe um vídeo do YouTube válido.`,
            );
          if (aula.tipo !== 'video' && aula.duracao_segundos !== undefined)
            throw new BadRequestException(
              `${label}: duração é aceita somente para vídeos.`,
            );
        }
      }
    }

    return this.dataSource.transaction(async (manager) => {
      const created: Array<{ id: string; nome: string }> = [];
      for (const item of input.cursos) {
        const course = await manager.save(
          manager.create(Curso, {
            nome: item.nome.trim(),
            descricao: item.descricao?.trim() || null,
            carga_horaria: item.carga_horaria ?? null,
            categoria: item.categoria?.trim() || null,
            publico_alvo: item.publico_alvo ?? 'geral',
            status: CursoStatus.RASCUNHO,
            id_instrutor: actor.userId,
          }),
        );
        const initial = await manager.findOneOrFail(Modulo, {
          where: { id_curso: course.id },
          order: { ordem: 'ASC' },
        });
        let order = 0;
        for (const [index, source] of item.modulos.entries()) {
          const modulo =
            index === 0
              ? await manager.save(Modulo, {
                  ...initial,
                  titulo: source.titulo.trim(),
                })
              : await manager.save(
                  manager.create(Modulo, {
                    id_curso: course.id,
                    titulo: source.titulo.trim(),
                    ordem: index + 1,
                  }),
                );
          for (const lesson of source.aulas) {
            const video = lesson.tipo === 'video';
            const url = lesson.url_video || lesson.url!;
            await manager.save(
              manager.create(Aula, {
                id_curso: course.id,
                id_modulo: modulo.id,
                id_instrutor: actor.userId,
                titulo: lesson.titulo.trim(),
                descricao: lesson.descricao?.trim() || null,
                tipo: lesson.tipo as AulaTipo,
                url_video: url,
                ordem: ++order,
                duracao_segundos: video
                  ? (lesson.duracao_segundos ?? null)
                  : null,
                duracao_minutos:
                  video && lesson.duracao_segundos
                    ? Math.ceil(lesson.duracao_segundos / 60)
                    : null,
                youtube_video_id: video ? extractYoutubeVideoId(url) : null,
                youtube_embeddable: null,
                youtube_validado_em: null,
                youtube_proxima_validacao_em: null,
              }),
            );
          }
        }
        created.push({ id: course.id, nome: course.nome });
      }
      return { cursos: created };
    });
  }
}

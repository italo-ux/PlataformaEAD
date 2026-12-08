/* eslint-disable @typescript-eslint/unbound-method */
import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { UserRole } from '../auth/user-role.enum';
import { CursosController } from './cursos.controller';
import { ImportCursosService } from './import-cursos.service';
import { ImportCursosDto } from './dto/import-cursos.dto';
import { Curso } from './curso.entity';
import { Modulo } from './modulo.entity';
import { Aula } from './aula.entity';

const actor = {
  userId: 'admin-id',
  email: 'admin@example.test',
  role: UserRole.ADMIN,
};
const input: ImportCursosDto = {
  cursos: [
    {
      nome: 'Curso',
      modulos: [
        {
          titulo: 'Introdução',
          aulas: [
            {
              titulo: 'Vídeo',
              tipo: 'video',
              url_video: 'https://youtu.be/dQw4w9WgXcQ',
            },
          ],
        },
        {
          titulo: 'Prática',
          aulas: [
            {
              titulo: 'Material',
              tipo: 'link',
              url: 'https://example.com/material',
            },
          ],
        },
      ],
    },
  ],
};

describe('ImportCursosService', () => {
  it('restringe a rota de importação a administradores', () => {
    expect(
      Reflect.getMetadata('roles', CursosController.prototype.importar),
    ).toEqual([UserRole.ADMIN]);
  });

  it('importa cursos, módulos e aulas em uma transação, mantendo vídeos para revisão', async () => {
    const saved: Array<Record<string, unknown>> = [];
    const manager = {
      create: jest.fn(
        (_entity: unknown, data: Record<string, unknown>) => data,
      ),
      save: jest.fn((...args: unknown[]) => {
        const entity = args.length === 2 ? args[1] : args[0];
        const record = { ...(entity as Record<string, unknown>) };
        if ('nome' in record) record.id = 'curso-id';
        if ('id_curso' in record && 'titulo' in record && !('tipo' in record))
          record.id = record.id ?? 'modulo-2';
        saved.push(record);
        return Promise.resolve(record);
      }),
      findOneOrFail: jest.fn(() =>
        Promise.resolve({
          id: 'modulo-1',
          id_curso: 'curso-id',
          titulo: 'Módulo 1',
          ordem: 1,
        }),
      ),
    };
    const source = {
      transaction: jest.fn((callback: (m: typeof manager) => unknown) =>
        Promise.resolve(callback(manager)),
      ),
    } as unknown as DataSource;
    const result = await new ImportCursosService(source).importar(input, actor);
    expect(result.cursos).toEqual([{ id: 'curso-id', nome: 'Curso' }]);
    expect(source.transaction).toHaveBeenCalledTimes(1);
    expect(manager.create).toHaveBeenCalledWith(
      Curso,
      expect.objectContaining({
        status: 'rascunho',
        id_instrutor: actor.userId,
      }),
    );
    expect(manager.save).toHaveBeenCalledWith(
      Modulo,
      expect.objectContaining({ id: 'modulo-1', titulo: 'Introdução' }),
    );
    expect(manager.create).toHaveBeenCalledWith(
      Aula,
      expect.objectContaining({
        titulo: 'Vídeo',
        id_modulo: 'modulo-1',
        youtube_embeddable: null,
        duracao_segundos: null,
      }),
    );
    expect(manager.create).toHaveBeenCalledWith(
      Aula,
      expect.objectContaining({
        titulo: 'Material',
        id_modulo: 'modulo-2',
        ordem: 2,
      }),
    );
  });

  it('rejeita URL inválida antes de iniciar qualquer gravação', async () => {
    const source = { transaction: jest.fn() } as unknown as DataSource;
    const invalid: ImportCursosDto = {
      cursos: [
        {
          nome: 'Curso',
          modulos: [
            {
              titulo: 'Módulo',
              aulas: [
                {
                  titulo: 'Aula',
                  tipo: 'video',
                  url_video: 'https://example.com/video',
                },
              ],
            },
          ],
        },
      ],
    };
    await expect(
      new ImportCursosService(source).importar(invalid, actor),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(source.transaction).not.toHaveBeenCalled();
  });
});

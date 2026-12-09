import { DataSource } from 'typeorm';
import { StudentProgressService } from './student-progress.service';
import { StudentProgressController } from './student-progress.controller';
import { ROLES_KEY } from '../auth/roles.decorator';
import { UserRole } from '../auth/user-role.enum';

describe('StudentProgressService', () => {
  const query = jest.fn();
  const service = new StudentProgressService({
    query,
  } as unknown as DataSource);

  beforeEach(() => query.mockReset());

  it('restricts ranking to administrators and achievements to students', () => {
    expect(
      Reflect.getMetadata(
        ROLES_KEY,
        StudentProgressController.prototype.ranking,
      ),
    ).toEqual([UserRole.ADMIN]);
    expect(
      Reflect.getMetadata(
        ROLES_KEY,
        StudentProgressController.prototype.achievements,
      ),
    ).toEqual([UserRole.ALUNO, UserRole.FUNCIONARIO]);
  });

  it('derives achievement statuses and filters from completed courses and trails', async () => {
    query.mockResolvedValue([
      { id: 'a', name: 'Ana', completed: '5', trails: '0', certificates: '5' },
    ]);
    const result = await service.getAchievements('a', 'em_progresso');
    expect(query.mock.calls[0][1]).toEqual(['a']);
    expect(result.stats).toEqual({ total: 3, conquered: 1, locked: 1 });
    expect(result.achievements).toMatchObject([
      { title: 'Especialista', progress: { current: 5, target: 10 } },
    ]);
  });

  it('orders students by earned achievements then completed courses', async () => {
    query.mockResolvedValue([
      { id: 'a', name: 'Ana', completed: '9', trails: '0', certificates: '9' },
      { id: 'b', name: 'Bia', completed: '1', trails: '1', certificates: '1' },
      {
        id: 'c',
        name: 'Caio',
        completed: '10',
        trails: '0',
        certificates: '10',
      },
    ]);
    const result = await service.getRanking();
    expect(result.map((row) => row.name)).toEqual(['Caio', 'Bia', 'Ana']);
    expect(result.map((row) => row.position)).toEqual([1, 2, 3]);
  });

  it('includes earned dates and leaves locked achievements without a date', async () => {
    const first = new Date('2026-01-01T12:00:00Z');
    const trail = new Date('2026-02-01T12:00:00Z');
    query.mockResolvedValueOnce([
      { id: 'a', name: 'Ana', completed: '2', trails: '1', certificates: '2' },
    ]);
    query.mockResolvedValueOnce([{ first, tenth: null, trail }]);
    const result = await service.getAchievements('a');
    expect(
      result.achievements.map((achievement) => achievement.acquiredAt),
    ).toEqual([first, null, trail]);
    expect(query.mock.calls[1][1]).toEqual(['a']);
  });

  it('keeps the date unknown when completion dates are unavailable', async () => {
    query.mockResolvedValueOnce([
      { id: 'a', name: 'Ana', completed: '10', trails: '1', certificates: '0' },
    ]);
    query.mockResolvedValueOnce([{ first: null, tenth: null, trail: null }]);
    const result = await service.getAchievements('a');
    expect(
      result.achievements.every(
        (achievement) =>
          achievement.status === 'conquistada' &&
          achievement.acquiredAt === null,
      ),
    ).toBe(true);
  });
});

import { DataSource } from 'typeorm';
import { ExerciseService } from '~exercise/services/exercise.service';
import { DomainException } from '~shared/exceptions/domain.exception';
import { UnitConversionService } from '~unit/services/unit-conversion.service';
import { WorkoutEntryEntity } from '~workout/entities/workout-entry.entity';
import { WorkoutSetEntity } from '~workout/entities/workout-set.entity';
import { WorkoutEntryRepository } from '~workout/repositories/workout-entry.repository';
import { WorkoutSetRepository } from '~workout/repositories/workout-set.repository';
import { WorkoutService } from '~workout/services/workout.service';
import { LogWorkoutParamsType } from '~workout/types/log-workout-params.type';

describe('WorkoutService', () => {
    const userId = '0193b5c0-0000-7000-8000-000000000001';
    const benchSet = { reps: 5, weight: 100, unit: 'kg' };
    let entryRepository: { create: jest.Mock; insertMany: jest.Mock };
    let setRepository: { create: jest.Mock; insertMany: jest.Mock };
    let service: WorkoutService;

    beforeEach(() => {
        entryRepository = {
            create: jest.fn((row) => row),
            insertMany: jest.fn(async (rows: WorkoutEntryEntity[]) =>
                rows.map((row, index) => ({ ...row, id: `entry-${index}`, createdAt: new Date(0) }))
            )
        };
        setRepository = {
            create: jest.fn((row) => row),
            insertMany: jest.fn(async (rows: WorkoutSetEntity[]) =>
                rows.map((row, index) => ({ ...row, id: `set-${index}` }))
            )
        };
        const manager = { withRepository: (repository: unknown) => repository };
        const dataSource = { transaction: (work: (m: typeof manager) => unknown) => work(manager) };
        // The fake catalog knows only 'bench press'.
        const exerciseService = {
            resolveMetadata: jest.fn(
                async (names: string[]) =>
                    new Map(
                        names
                            .filter((name) => name === 'bench press')
                            .map((name) => [name, { name: 'Bench Press', muscleGroups: ['chest'] }])
                    )
            )
        };
        service = new WorkoutService(
            dataSource as unknown as DataSource,
            entryRepository as unknown as WorkoutEntryRepository,
            setRepository as unknown as WorkoutSetRepository,
            exerciseService as unknown as ExerciseService,
            new UnitConversionService()
        );
    });

    async function logEntry(params: Omit<LogWorkoutParamsType, 'userId'>): Promise<WorkoutEntryEntity> {
        await service.logWorkout({ userId, ...params });
        return entryRepository.insertMany.mock.calls[0][0][0];
    }

    it('takes the date in the timestamp offset when no timezone is given', async () => {
        const entry = await logEntry({
            date: '2026-11-25T01:00:00+07:00',
            entries: [{ exerciseName: 'Bench Press', sets: [benchSet] }]
        });

        expect(entry.workoutDate).toBe('2026-11-25');
        expect(entry.performedAt?.toISOString()).toBe('2026-11-24T18:00:00.000Z');
        expect(entry.timezone).toBeNull();
    });

    it('takes the date in the given timezone', async () => {
        const entry = await logEntry({
            date: '2026-11-25T01:00:00+07:00',
            timezone: 'America/Los_Angeles',
            entries: [{ exerciseName: 'Bench Press', sets: [benchSet] }]
        });

        expect(entry.workoutDate).toBe('2026-11-24');
        expect(entry.performedAt?.toISOString()).toBe('2026-11-24T18:00:00.000Z');
        expect(entry.timezone).toBe('America/Los_Angeles');
    });

    it('crosses midnight forward into the given timezone', async () => {
        const entry = await logEntry({
            date: '2026-11-24T23:30:00Z',
            timezone: 'Asia/Ho_Chi_Minh',
            entries: [{ exerciseName: 'Bench Press', sets: [benchSet] }]
        });

        expect(entry.workoutDate).toBe('2026-11-25');
    });

    it('stores a calendar date as submitted with no instant', async () => {
        const entry = await logEntry({
            date: '2026-11-24',
            entries: [{ exerciseName: 'Bench Press', sets: [benchSet] }]
        });

        expect(entry.workoutDate).toBe('2026-11-24');
        expect(entry.performedAt).toBeNull();
    });

    it('lets the entry date override the request date', async () => {
        const entry = await logEntry({
            date: '2026-11-24',
            entries: [{ exerciseName: 'Bench Press', date: '2026-11-20', sets: [benchSet] }]
        });

        expect(entry.workoutDate).toBe('2026-11-20');
    });

    it('keeps weight and unit verbatim, converts to kg and normalizes the exercise name', async () => {
        const entry = await logEntry({
            date: '2026-11-24',
            entries: [{ exerciseName: ' Bench PRESS ', sets: [{ reps: 5, weight: 100, unit: 'lb' }] }]
        });
        const [set] = setRepository.insertMany.mock.calls[0][0];

        expect(entry.exerciseName).toBe('bench press');
        expect(set).toMatchObject({ entryId: 'entry-0', reps: 5, weight: 100, unit: 'lb' });
        expect(set.weightKg).toBeCloseTo(45.359237, 6);
    });

    it('rejects unknown exercises with their field paths and writes nothing', async () => {
        const result = service.logWorkout({
            userId,
            date: '2026-11-24',
            entries: [
                { exerciseName: 'Bench Press', sets: [benchSet] },
                { exerciseName: 'Mystery Lift', sets: [benchSet] },
                { exerciseName: 'bench  press', sets: [benchSet] }
            ]
        });

        await expect(result).rejects.toBeInstanceOf(DomainException);
        await expect(result).rejects.toMatchObject({
            details: [
                { field: 'entries[1].exerciseName', code: 'VALIDATION_ERROR' },
                { field: 'entries[2].exerciseName', code: 'VALIDATION_ERROR' }
            ]
        });
        expect(entryRepository.insertMany).not.toHaveBeenCalled();
    });
});

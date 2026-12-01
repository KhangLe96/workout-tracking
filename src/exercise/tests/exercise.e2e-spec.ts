import { readFileSync } from 'fs';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { ExerciseService } from '~exercise/services/exercise.service';
import { ExerciseDefinitionType } from '~exercise/types/exercise-definition.type';
import { DatabaseTestHelper } from '~shared/tests/database-test.helper';
import { TestHelper } from '~shared/tests/test.helper';

const fixture: ExerciseDefinitionType[] = [
    { name: 'Bench Press', muscleGroups: ['chest', 'triceps', 'shoulders'] },
    { name: 'Squat', muscleGroups: ['quadriceps', 'glutes'] }
];

describe('ExerciseService', () => {
    const testHelper = new TestHelper();
    let dataSource: DataSource;
    let exerciseService: ExerciseService;

    beforeAll(async () => {
        await testHelper.initialize();
        dataSource = await testHelper.getService(DataSource);
        exerciseService = await testHelper.getService(ExerciseService);
    });

    beforeEach(async () => {
        await testHelper.getTestHelperModule(DatabaseTestHelper).truncateAll();
    });

    afterAll(async () => {
        await testHelper.close();
    });

    async function countRows(table: string): Promise<number> {
        const [{ count }] = await dataSource.query(`SELECT count(*)::int AS count FROM workout."${table}"`);
        return count;
    }

    async function getExerciseIds(): Promise<string[]> {
        const rows: { id: string }[] = await dataSource.query('SELECT id FROM workout.exercise ORDER BY id');
        return rows.map((row) => row.id);
    }

    it('runs the exercise migration on boot', async () => {
        const rows: { name: string }[] = await dataSource.query('SELECT name FROM workout.migrations');

        expect(rows.map((row) => row.name)).toContainEqual(expect.stringMatching(/^CreateExerciseTables\d+$/));
    });

    it('stores every exercise and its muscle groups', async () => {
        await exerciseService.seed(fixture);

        const metadata = await exerciseService.resolveMetadata(['bench press', 'squat', 'unknown']);

        expect(metadata).toEqual(
            new Map([
                ['bench press', { name: 'Bench Press', muscleGroups: ['chest', 'shoulders', 'triceps'] }],
                ['squat', { name: 'Squat', muscleGroups: ['glutes', 'quadriceps'] }]
            ])
        );
    });

    it('is idempotent when seeded twice', async () => {
        await exerciseService.seed(fixture);
        const idsAfterFirstSeed = await getExerciseIds();

        await exerciseService.seed(fixture);

        expect(await countRows('exercise')).toBe(2);
        expect(await countRows('exercise_muscle_group')).toBe(5);
        expect(await getExerciseIds()).toEqual(idsAfterFirstSeed);
    });

    it('applies a changed mapping on re-seed', async () => {
        await exerciseService.seed(fixture);

        await exerciseService.seed([{ name: 'Bench Press', muscleGroups: ['chest'] }]);

        expect((await exerciseService.resolveMetadata(['bench press'])).get('bench press')?.muscleGroups).toEqual([
            'chest'
        ]);
    });

    it('seeds the real exercises data file', async () => {
        const definitions: ExerciseDefinitionType[] = JSON.parse(
            readFileSync(join(__dirname, '..', 'data', 'exercises.json'), 'utf8')
        );

        await exerciseService.seed(definitions);

        expect(await countRows('exercise')).toBe(definitions.length);
    });
});

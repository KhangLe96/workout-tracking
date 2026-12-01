import { DataSource } from 'typeorm';
import { ExerciseMuscleGroupEntity } from '~exercise/entities/exercise-muscle-group.entity';
import { ExerciseEntity } from '~exercise/entities/exercise.entity';
import { MuscleGroupEntity } from '~exercise/entities/muscle-group.entity';
import { ExerciseService } from '~exercise/services/exercise.service';
import { DatabaseTestHelper } from '~shared/tests/database-test.helper';
import { TestHelper } from '~shared/tests/test.helper';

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

    it('resolves metadata with sorted muscle groups and skips unknown keys', async () => {
        const [chest, triceps] = await dataSource
            .getRepository(MuscleGroupEntity)
            .save([{ code: 'chest' }, { code: 'triceps' }]);
        const exercise = await dataSource
            .getRepository(ExerciseEntity)
            .save({ name: 'Bench Press', normalizedName: 'bench press' });
        await dataSource.getRepository(ExerciseMuscleGroupEntity).insert([
            { exerciseId: exercise.id, muscleGroupId: triceps.id },
            { exerciseId: exercise.id, muscleGroupId: chest.id }
        ]);

        const metadata = await exerciseService.resolveMetadata(['bench press', 'unknown']);

        expect(metadata).toEqual(
            new Map([['bench press', { name: 'Bench Press', muscleGroups: ['chest', 'triceps'] }]])
        );
    });
});

import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '~app.module';
import { ExerciseMuscleGroupEntity } from '~exercise/entities/exercise-muscle-group.entity';
import { ExerciseEntity } from '~exercise/entities/exercise.entity';
import { MuscleGroupEntity } from '~exercise/entities/muscle-group.entity';
import { normalizeExerciseName } from '~exercise/helpers/exercise-name.helper';
import { ExerciseDefinitionType } from '~scripts/types/exercise-definition.type';
import { createWinstonLogger } from '~shared/config/logger.config';
import { EnvironmentVariablesValidation } from '~shared/validations/environment-variables.validation';
import exercises from './data/exercises.json';
import muscleGroupCodes from './data/muscle-groups.json';

const logger = new Logger('SeedExercises');

// The DB owns the catalog once it exists (it may be edited through an admin API), so seed only an empty catalog.
export async function seedExercises(
    dataSource: DataSource,
    muscleGroupCodes: string[],
    exercises: ExerciseDefinitionType[]
): Promise<void> {
    await dataSource.transaction(async (manager) => {
        const isCatalogPopulated = (await manager.exists(MuscleGroupEntity)) || (await manager.exists(ExerciseEntity));
        if (isCatalogPopulated) {
            logger.log({ message: 'Exercise catalog already populated, seed skipped' });
            return;
        }

        const { identifiers: muscleGroupIdentifiers } = await manager.insert(
            MuscleGroupEntity,
            muscleGroupCodes.map((code) => ({ code }))
        );
        const muscleGroupIdByCode = new Map(
            muscleGroupCodes.map((code, index) => [code, muscleGroupIdentifiers[index].id])
        );
        const { identifiers: exerciseIdentifiers } = await manager.insert(
            ExerciseEntity,
            exercises.map((exercise) => ({ name: exercise.name, normalizedName: normalizeExerciseName(exercise.name) }))
        );
        await manager.insert(
            ExerciseMuscleGroupEntity,
            exercises.flatMap((exercise, index) =>
                exercise.muscleGroups.map((code) => ({
                    exerciseId: exerciseIdentifiers[index].id,
                    muscleGroupId: muscleGroupIdByCode.get(code)
                }))
            )
        );
        logger.log({
            message: 'Exercise catalog seeded',
            muscleGroupCount: muscleGroupCodes.length,
            exerciseCount: exercises.length
        });
    });
}

async function bootstrap(): Promise<void> {
    const app = await NestFactory.createApplicationContext(AppModule, { bufferLogs: true });
    app.useLogger(createWinstonLogger(app.get<ConfigService<EnvironmentVariablesValidation, true>>(ConfigService)));

    await seedExercises(app.get(DataSource), muscleGroupCodes, exercises);

    await app.close();
}

if (require.main === module) {
    void bootstrap();
}

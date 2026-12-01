import { Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ExerciseMuscleGroupEntity } from '~exercise/entities/exercise-muscle-group.entity';
import { ExerciseEntity } from '~exercise/entities/exercise.entity';
import { ExerciseMuscleGroupRepository } from '~exercise/repositories/exercise-muscle-group.repository';
import { ExerciseRepository } from '~exercise/repositories/exercise.repository';
import { ExerciseService } from '~exercise/services/exercise.service';

@Module({
    providers: [
        {
            provide: ExerciseRepository,
            useFactory: (dataSource: DataSource) => new ExerciseRepository(ExerciseEntity, dataSource.manager),
            inject: [DataSource]
        },
        {
            provide: ExerciseMuscleGroupRepository,
            useFactory: (dataSource: DataSource) =>
                new ExerciseMuscleGroupRepository(ExerciseMuscleGroupEntity, dataSource.manager),
            inject: [DataSource]
        },
        ExerciseService
    ],
    exports: [ExerciseService]
})
export class ExerciseModule {}

import { Module } from '@nestjs/common';
import { ExerciseModule } from '~exercise/exercise.module';
import { provideRepository } from '~shared/helpers/repository.helper';
import { UnitModule } from '~unit/unit.module';
import { WorkoutEntryEntity } from '~workout/entities/workout-entry.entity';
import { WorkoutSetEntity } from '~workout/entities/workout-set.entity';
import { WorkoutController } from '~workout/http/controllers/workout.controller';
import { WorkoutEntryResponseMapper } from '~workout/http/mappers/workout-entry-response.mapper';
import { WorkoutEntryRepository } from '~workout/repositories/workout-entry.repository';
import { WorkoutSetRepository } from '~workout/repositories/workout-set.repository';
import { WorkoutService } from '~workout/services/workout.service';

@Module({
    imports: [UnitModule, ExerciseModule],
    controllers: [WorkoutController],
    providers: [
        provideRepository(WorkoutEntryRepository, WorkoutEntryEntity),
        provideRepository(WorkoutSetRepository, WorkoutSetEntity),
        WorkoutService,
        WorkoutEntryResponseMapper
    ],
    exports: [WorkoutSetRepository]
})
export class WorkoutModule {}

import { Module } from '@nestjs/common';
import { ExerciseModule } from '~exercise/exercise.module';
import { provideRepository } from '~shared/helpers/repository.helper';
import { UnitModule } from '~unit/unit.module';
import { WorkoutEntryEntity } from '~workout/entities/workout-entry.entity';
import { WorkoutSetEntity } from '~workout/entities/workout-set.entity';
import { PersonalRecordController } from '~workout/http/controllers/personal-record.controller';
import { WorkoutController } from '~workout/http/controllers/workout.controller';
import { PersonalRecordResponseMapper } from '~workout/http/mappers/personal-record-response.mapper';
import { WorkoutEntryResponseMapper } from '~workout/http/mappers/workout-entry-response.mapper';
import { WorkoutEntryRepository } from '~workout/repositories/workout-entry.repository';
import { WorkoutSetRepository } from '~workout/repositories/workout-set.repository';
import { PersonalRecordService } from '~workout/services/personal-record.service';
import { WorkoutService } from '~workout/services/workout.service';

@Module({
    imports: [UnitModule, ExerciseModule],
    controllers: [WorkoutController, PersonalRecordController],
    providers: [
        provideRepository(WorkoutEntryRepository, WorkoutEntryEntity),
        provideRepository(WorkoutSetRepository, WorkoutSetEntity),
        WorkoutService,
        WorkoutEntryResponseMapper,
        PersonalRecordService,
        PersonalRecordResponseMapper
    ]
})
export class WorkoutModule {}

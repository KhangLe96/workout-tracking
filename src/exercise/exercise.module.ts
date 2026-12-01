import { Module } from '@nestjs/common';
import { ExerciseEntity } from '~exercise/entities/exercise.entity';
import { ExerciseRepository } from '~exercise/repositories/exercise.repository';
import { ExerciseService } from '~exercise/services/exercise.service';
import { provideRepository } from '~shared/helpers/repository.helper';

@Module({
    providers: [provideRepository(ExerciseRepository, ExerciseEntity), ExerciseService],
    exports: [ExerciseService]
})
export class ExerciseModule {}

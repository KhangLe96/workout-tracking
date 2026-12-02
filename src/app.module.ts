import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { validate } from '~shared/validations/environment-variables.validation';
import { throttlerConfig } from '~shared/config/throttler.config';
import { typeOrmConfig } from '~shared/config/typeorm.config';
import { AllExceptionsFilter } from '~shared/filters/all-exceptions.filter';
import { HealthModule } from '~health/health.module';
import { ExerciseModule } from '~exercise/exercise.module';
import { PersonalRecordModule } from '~personal-record/personal-record.module';
import { WorkoutModule } from '~workout/workout.module';

@Module({
    imports: [
        ConfigModule.forRoot({ isGlobal: true, validate }),
        throttlerConfig,
        typeOrmConfig,
        HealthModule,
        ExerciseModule,
        WorkoutModule,
        PersonalRecordModule
    ],
    providers: [
        {
            provide: APP_GUARD,
            useClass: ThrottlerGuard
        },
        {
            provide: APP_FILTER,
            useClass: AllExceptionsFilter
        }
    ]
})
export class AppModule {}

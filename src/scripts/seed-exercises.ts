import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { readFileSync } from 'fs';
import { join } from 'path';
import { AppModule } from '~app.module';
import { ExerciseService } from '~exercise/services/exercise.service';
import { ExerciseDefinitionType } from '~exercise/types/exercise-definition.type';
import { createWinstonLogger } from '~shared/config/logger.config';
import { EnvironmentVariablesValidation } from '~shared/validations/environment-variables.validation';

// Booting AppModule also creates the schema and runs pending migrations.
async function bootstrap(): Promise<void> {
    const app = await NestFactory.createApplicationContext(AppModule, { bufferLogs: true });
    app.useLogger(createWinstonLogger(app.get<ConfigService<EnvironmentVariablesValidation, true>>(ConfigService)));

    // Read at runtime, not imported: the `~` alias rewrite only handles .ts/.js, and nest-cli copies the JSON to dist/.
    const definitions: ExerciseDefinitionType[] = JSON.parse(
        readFileSync(join(__dirname, '..', 'exercise', 'data', 'exercises.json'), 'utf8')
    );
    await app.get(ExerciseService).seed(definitions);
    new Logger('SeedExercises').log({ message: 'Exercises seeded', exerciseCount: definitions.length });

    await app.close();
}

bootstrap();

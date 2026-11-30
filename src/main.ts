import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from '~app.module';
import { configureApp } from '~shared/config/app-setup.config';
import { EnvironmentVariablesValidation } from '~shared/validations/environment-variables.validation';

async function bootstrap() {
    const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true, bodyParser: false });
    configureApp(app);

    const config = app.get<ConfigService<EnvironmentVariablesValidation, true>>(ConfigService);
    await app.listen(config.get('PORT', { infer: true }));
}

bootstrap();

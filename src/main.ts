import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from '~app.module';
import { configureApp } from '~shared/config/app-setup.config';
import { EnvironmentVariables } from '~shared/config/environment-variables';

async function bootstrap() {
    const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true, bodyParser: false });
    configureApp(app);

    const config = app.get<ConfigService<EnvironmentVariables, true>>(ConfigService);
    await app.listen(config.get('PORT', { infer: true }));
}

bootstrap();

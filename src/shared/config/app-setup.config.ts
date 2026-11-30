import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import helmet from 'helmet';
import { buildCorsOptions } from '~shared/config/cors.config';
import { EnvironmentVariablesValidation } from '~shared/validations/environment-variables.validation';
import { createWinstonLogger, requestLoggerMiddleware } from '~shared/config/logger.config';
import { setupSwagger } from '~shared/config/swagger.config';
import { validationExceptionFactory } from '~shared/validations/validation-exception.factory';

export function configureApp(app: NestExpressApplication): void {
    const config = app.get<ConfigService<EnvironmentVariablesValidation, true>>(ConfigService);

    app.useLogger(createWinstonLogger(config));
    app.use(requestLoggerMiddleware);
    app.use(helmet());
    app.use(compression());
    app.useBodyParser('json', { limit: config.get('BODY_LIMIT', { infer: true }) });
    app.enableCors(buildCorsOptions(config.get('WHITELIST_DOMAINS', { infer: true })));
    app.useGlobalPipes(
        new ValidationPipe({
            whitelist: true,
            forbidNonWhitelisted: true,
            transform: true,
            exceptionFactory: validationExceptionFactory
        })
    );
    app.setGlobalPrefix('api/v1', { exclude: ['health'] });
    setupSwagger(app);
    app.enableShutdownHooks();
}

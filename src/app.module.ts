import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { validate } from '~shared/validations/environment-variables.validation';
import { throttlerConfig } from '~shared/config/throttler.config';
import { AllExceptionsFilter } from '~shared/filters/all-exceptions.filter';

@Module({
    imports: [ConfigModule.forRoot({ isGlobal: true, validate }), throttlerConfig],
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

import { LoggerService, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NextFunction, Request, Response } from 'express';
import { TransformableInfo } from 'logform';
import { isEmpty, isNil, omitBy } from 'lodash';
import { WinstonModule } from 'nest-winston';
import { randomUUID } from 'node:crypto';
import { format, transports } from 'winston';
import { EnvironmentVariablesValidation } from '~shared/validations/environment-variables.validation';
import { LogLevelEnum } from '~shared/enums/log-level.enum';
import { NodeEnvironmentEnum } from '~shared/enums/node-environment.enum';

const timeFormat = 'YYYY-MM-DD HH:mm:ss';
const maxRequestIdLength = 128;
const requestLogger = new Logger('HTTP');

export function createWinstonLogger(config: ConfigService<EnvironmentVariablesValidation, true>): LoggerService {
    const logLevel = config.get('LOG_LEVEL', { infer: true });
    const isSilent = logLevel === LogLevelEnum.SILENT;
    const isDevelopment = config.get('NODE_ENV', { infer: true }) === NodeEnvironmentEnum.DEVELOPMENT;

    return WinstonModule.createLogger({
        level: isSilent ? undefined : logLevel,
        transports: [
            new transports.Console({
                silent: isSilent,
                format: isDevelopment ? createDevelopmentFormat() : format.combine(format.timestamp(), format.json())
            })
        ]
    });
}

function createDevelopmentFormat() {
    return format.combine(
        format.cli(),
        format.splat(),
        format.timestamp({ format: timeFormat }),
        format.printf(formatLog)
    );
}

function formatLog(info: TransformableInfo): string {
    const { timestamp, level, context, message, ...fields } = info;
    const fieldsText = isEmpty(fields) ? '' : ` ${JSON.stringify(fields)}`;
    return `${timestamp} ${level} ${context ? [context] : ''} ${message}${fieldsText}`;
}

export function requestLoggerMiddleware(req: Request, res: Response, next: NextFunction): void {
    const requestId = resolveRequestId(req.header('x-request-id'));
    res.locals.requestId = requestId;
    res.setHeader('x-request-id', requestId);
    const start = process.hrtime.bigint();

    res.on('finish', () => {
        requestLogger.log(
            omitBy(
                {
                    message: 'request completed',
                    requestId,
                    method: req.method,
                    path: req.path,
                    statusCode: res.statusCode,
                    durationMs: Number(process.hrtime.bigint() - start) / 1e6,
                    userId: extractUserId(req)
                },
                isNil
            )
        );
    });

    next();
}

export function resolveRequestId(incomingRequestId: string | undefined): string {
    if (incomingRequestId && incomingRequestId.length <= maxRequestIdLength) {
        return incomingRequestId;
    }
    return randomUUID();
}

export function extractUserId(req: Request): string | undefined {
    return req.params?.userId ?? req.originalUrl.match(/\/users\/([0-9a-f-]{36})(?:\/|\?|$)/i)?.[1];
}

import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter } from 'events';
import { Request, Response } from 'express';
import { transports } from 'winston';
import { EnvironmentVariables } from '~shared/config/environment-variables';
import {
    createWinstonLogger,
    extractUserId,
    requestLoggerMiddleware,
    resolveRequestId
} from '~shared/config/logger.config';
import { LogLevelEnum } from '~shared/enums/log-level.enum';
import { NodeEnvironmentEnum } from '~shared/enums/node-environment.enum';

const userId = '3f1c2a9e-6b7d-4e8f-9a0b-1c2d3e4f5a6b';
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function createRequest(overrides: Partial<Record<string, unknown>> = {}, headers: Record<string, string> = {}) {
    return {
        method: 'POST',
        path: '/api/v1/workouts',
        originalUrl: '/api/v1/workouts?cursor=secret-cursor',
        params: {},
        body: { password: 'hunter2' },
        headers: { authorization: 'Bearer top-secret', cookie: 'session=abc', ...headers },
        header: (name: string) => headers[name.toLowerCase()],
        ...overrides
    } as unknown as Request;
}

function createResponse() {
    return Object.assign(new EventEmitter(), {
        locals: {},
        statusCode: 201,
        setHeader: jest.fn()
    }) as unknown as Response & EventEmitter & { setHeader: jest.Mock };
}

describe('requestLoggerMiddleware', () => {
    let logSpy: jest.SpyInstance;

    beforeEach(() => {
        logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    });

    afterEach(() => {
        logSpy.mockRestore();
    });

    function runMiddleware(request: Request) {
        const response = createResponse();
        const next = jest.fn();
        requestLoggerMiddleware(request, response, next);
        return { response, next };
    }

    it('emits exactly one log line on finish with the required fields', () => {
        const { response, next } = runMiddleware(createRequest());

        expect(next).toHaveBeenCalledTimes(1);
        expect(logSpy).not.toHaveBeenCalled();

        response.emit('finish');

        expect(logSpy).toHaveBeenCalledTimes(1);
        expect(logSpy.mock.calls[0][0]).toEqual({
            message: 'request completed',
            requestId: response.locals.requestId,
            method: 'POST',
            path: '/api/v1/workouts',
            statusCode: 201,
            durationMs: expect.any(Number)
        });
    });

    it('never logs the body, headers or query string', () => {
        const { response } = runMiddleware(createRequest());
        response.emit('finish');

        const line = JSON.stringify(logSpy.mock.calls[0][0]);
        expect(line).not.toMatch(/hunter2|top-secret|session=abc|secret-cursor/);
    });

    it('includes userId from req.params', () => {
        const { response } = runMiddleware(createRequest({ params: { userId } }));
        response.emit('finish');

        expect(logSpy.mock.calls[0][0]).toMatchObject({ userId });
    });

    it('falls back to the URL when req.params no longer holds userId', () => {
        const { response } = runMiddleware(
            createRequest({ originalUrl: `/api/v1/users/${userId}/workouts?limit=5`, params: {} })
        );
        response.emit('finish');

        expect(logSpy.mock.calls[0][0]).toMatchObject({ userId });
    });

    it('reuses an incoming x-request-id and echoes it in the header', () => {
        const { response } = runMiddleware(createRequest({}, { 'x-request-id': 'abc-123' }));

        expect(response.locals.requestId).toBe('abc-123');
        expect(response.setHeader).toHaveBeenCalledWith('x-request-id', 'abc-123');
    });

    it('generates and echoes a UUID when no x-request-id is sent', () => {
        const { response } = runMiddleware(createRequest());

        expect(response.locals.requestId).toMatch(uuidPattern);
        expect(response.setHeader).toHaveBeenCalledWith('x-request-id', response.locals.requestId);
    });
});

describe('resolveRequestId', () => {
    it('keeps an id of up to 128 characters', () => {
        const id = 'a'.repeat(128);
        expect(resolveRequestId(id)).toBe(id);
    });

    it('replaces an over-long id', () => {
        expect(resolveRequestId('a'.repeat(129))).toMatch(uuidPattern);
    });

    it('replaces an empty or missing id', () => {
        expect(resolveRequestId('')).toMatch(uuidPattern);
        expect(resolveRequestId(undefined)).toMatch(uuidPattern);
    });
});

describe('extractUserId', () => {
    it('returns undefined when the path has no /users/:userId segment', () => {
        expect(extractUserId(createRequest())).toBeUndefined();
    });
});

describe('createWinstonLogger', () => {
    // Spy on the transport itself: where Console writes (console._stdout vs console.log) differs under Jest.
    let transportSpy: jest.SpyInstance;

    beforeEach(() => {
        const consoleTransport = transports.Console.prototype as {
            log: (info: Record<symbol, string>, next: () => void) => void;
        };
        transportSpy = jest.spyOn(consoleTransport, 'log').mockImplementation((_info, next) => next());
    });

    afterEach(() => {
        transportSpy.mockRestore();
    });

    function writtenLines(): string[] {
        return transportSpy.mock.calls.map(([info]) => info[Symbol.for('message')]);
    }

    function createLogger(env: Partial<EnvironmentVariables>) {
        return createWinstonLogger(new ConfigService<EnvironmentVariables, true>(env));
    }

    it('writes one JSON line with timestamp, level and structured fields outside development', () => {
        createLogger({ NODE_ENV: NodeEnvironmentEnum.PRODUCTION, LOG_LEVEL: LogLevelEnum.INFO }).log(
            { message: 'request completed', requestId: 'abc-123', statusCode: 200 },
            'HTTP'
        );

        expect(writtenLines()).toHaveLength(1);
        expect(JSON.parse(writtenLines()[0])).toEqual({
            timestamp: expect.any(String),
            level: 'info',
            message: 'request completed',
            context: 'HTTP',
            requestId: 'abc-123',
            statusCode: 200
        });
    });

    it('drops lines below LOG_LEVEL', () => {
        createLogger({ NODE_ENV: NodeEnvironmentEnum.PRODUCTION, LOG_LEVEL: LogLevelEnum.WARN }).log('hidden');

        expect(writtenLines()).toEqual([]);
    });

    it('writes nothing when LOG_LEVEL is silent', () => {
        createLogger({ NODE_ENV: NodeEnvironmentEnum.PRODUCTION, LOG_LEVEL: LogLevelEnum.SILENT }).error('hidden');

        expect(writtenLines()).toEqual([]);
    });
});

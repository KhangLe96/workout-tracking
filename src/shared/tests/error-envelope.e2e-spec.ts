import { Logger } from '@nestjs/common';
import { Response } from 'supertest';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';
import { ErrorProbeController } from '~shared/tests/mocks/error-probe.controller';
import { TestHelper } from '~shared/tests/test.helper';

const userId = '3f1c2a9e-6b7d-4e8f-9a0b-1c2d3e4f5a6b';
const probePath = `/api/v1/__test/users/${userId}/probe`;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function expectEnvelope(res: Response, status: number, code: ErrorCodeEnum): void {
    expect(res.status).toBe(status);
    expect(Object.keys(res.body)).toEqual(['error']);
    expect(Object.keys(res.body.error).sort()).toEqual(['code', 'details', 'message', 'requestId']);
    expect(res.body.error.code).toBe(code);
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
}

async function createTestHelper(): Promise<TestHelper> {
    const testHelper = new TestHelper();
    await testHelper.initialize({ controllers: [ErrorProbeController] });
    return testHelper;
}

describe('Error envelope (e2e)', () => {
    let testHelper: TestHelper;

    beforeAll(async () => {
        testHelper = await createTestHelper();
    });

    afterAll(async () => {
        await testHelper.close();
    });

    it('serves Swagger UI at /api/docs', async () => {
        const res = await testHelper.get('/api/docs');

        expect(res.status).toBe(200);
    });

    it('returns 404 NOT_FOUND for an unknown route', async () => {
        const res = await testHelper.get('/api/v1/nope');

        expectEnvelope(res, 404, ErrorCodeEnum.NOT_FOUND);
        expect(res.body.error.details).toEqual([]);
    });

    it('returns 413 PAYLOAD_TOO_LARGE for a body over BODY_LIMIT', async () => {
        const res = await testHelper.post('/api/v1/__test/echo').send({ data: 'x'.repeat(2048) });

        expectEnvelope(res, 413, ErrorCodeEnum.PAYLOAD_TOO_LARGE);
    });

    it('returns 400 VALIDATION_ERROR for malformed JSON', async () => {
        const res = await testHelper
            .post('/api/v1/__test/echo')
            .set('Content-Type', 'application/json')
            .send('{bad json');

        expectEnvelope(res, 400, ErrorCodeEnum.VALIDATION_ERROR);
        expect(res.body.error.message).toBe('Request body is not valid JSON.');
    });

    it('returns 500 INTERNAL_ERROR without leaking internals', async () => {
        const errorSpy = jest.spyOn(Logger.prototype, 'error');

        const res = await testHelper.get('/api/v1/__test/boom');

        expectEnvelope(res, 500, ErrorCodeEnum.INTERNAL_ERROR);
        expect(res.text).not.toMatch(/SELECT|secret|stack/);
        expect(errorSpy).toHaveBeenCalledTimes(1);
        errorSpy.mockRestore();
    });

    it('echoes an incoming x-request-id in the header and the body', async () => {
        const res = await testHelper.get('/api/v1/nope').set('x-request-id', 'abc-123');

        expect(res.headers['x-request-id']).toBe('abc-123');
        expectEnvelope(res, 404, ErrorCodeEnum.NOT_FOUND);
    });

    it('generates a UUID request id when none is sent', async () => {
        const res = await testHelper.get('/api/v1/nope');

        expect(res.headers['x-request-id']).toMatch(uuidPattern);
        expectEnvelope(res, 404, ErrorCodeEnum.NOT_FOUND);
    });

    it('replaces an over-long incoming request id', async () => {
        const res = await testHelper.get('/api/v1/nope').set('x-request-id', 'a'.repeat(200));

        expect(res.headers['x-request-id']).toMatch(uuidPattern);
        expectEnvelope(res, 404, ErrorCodeEnum.NOT_FOUND);
    });
});

describe('Rate limiting (e2e)', () => {
    let testHelper: TestHelper;

    beforeAll(async () => {
        testHelper = await createTestHelper();
    });

    afterAll(async () => {
        await testHelper.close();
    });

    it('returns 429 RATE_LIMITED once the per-route limit is exceeded', async () => {
        await testHelper.get('/api/v1/__test/throttled').expect(200);
        await testHelper.get('/api/v1/__test/throttled').expect(200);

        const res = await testHelper.get('/api/v1/__test/throttled');

        expectEnvelope(res, 429, ErrorCodeEnum.RATE_LIMITED);
    });
});

describe('CORS (e2e)', () => {
    let testHelper: TestHelper;

    beforeAll(async () => {
        testHelper = await createTestHelper();
    });

    afterAll(async () => {
        await testHelper.close();
    });

    it('allows a whitelisted origin with a port wildcard', async () => {
        const res = await testHelper.get(probePath).set('Origin', 'http://localhost:4200');

        expect(res.status).toBe(200);
        expect(res.headers['access-control-allow-origin']).toBe('http://localhost:4200');
    });

    it('allows a whitelisted subdomain wildcard origin', async () => {
        const res = await testHelper.get(probePath).set('Origin', 'https://api.allowed.test');

        expect(res.status).toBe(200);
        expect(res.headers['access-control-allow-origin']).toBe('https://api.allowed.test');
    });

    it('rejects a non-whitelisted origin with 403 CORS_ORIGIN_NOT_ALLOWED', async () => {
        const res = await testHelper.get(probePath).set('Origin', 'https://evil.example');

        expectEnvelope(res, 403, ErrorCodeEnum.CORS_ORIGIN_NOT_ALLOWED);
        expect(res.text).not.toContain('evil.example');
    });

    it('allows a request without an Origin header', async () => {
        const res = await testHelper.get(probePath);

        expect(res.status).toBe(200);
    });
});

describe('Request logging (e2e)', () => {
    let testHelper: TestHelper;

    beforeAll(async () => {
        testHelper = await createTestHelper();
    });

    afterAll(async () => {
        await testHelper.close();
    });

    it('logs one request line including userId for a /users/:userId path', async () => {
        const logSpy = jest.spyOn(Logger.prototype, 'log');

        await testHelper.get(probePath).set('x-request-id', 'log-test-1').expect(200);

        const requestLines = logSpy.mock.calls
            .map(([line]) => line)
            .filter((line) => line?.message === 'request completed' && line?.requestId === 'log-test-1');
        expect(requestLines).toEqual([
            expect.objectContaining({ userId, method: 'GET', path: probePath, statusCode: 200 })
        ]);
        logSpy.mockRestore();
    });
});

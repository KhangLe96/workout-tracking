import { HttpStatus } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { TestHelper } from '~shared/tests/test.helper';

describe('GET /health', () => {
    describe('when the database is reachable', () => {
        const testHelper = new TestHelper();

        beforeAll(async () => {
            await testHelper.initialize();
        });

        afterAll(async () => {
            await testHelper.close();
        });

        it('returns 200 with the database up', async () => {
            const response = await testHelper.get('/health');

            expect(response.status).toBe(HttpStatus.OK);
            expect(response.body.info.database.status).toBe('up');
        });

        it('creates the workout schema and runs migrations on boot', async () => {
            const dataSource = await testHelper.getService(DataSource);

            const tables = await dataSource.query(
                'SELECT table_name FROM information_schema.tables WHERE table_schema = $1 AND table_name = $2',
                ['workout', 'migrations']
            );

            expect(tables).toHaveLength(1);
        });
    });

    describe('when the database is unreachable', () => {
        const testHelper = new TestHelper();

        beforeAll(async () => {
            await testHelper.initialize();
            await (await testHelper.getService(DataSource)).destroy();
        });

        afterAll(async () => {
            await testHelper.close();
        });

        it('returns 503 with the database down and no internal details', async () => {
            const response = await testHelper.get('/health');

            expect(response.status).toBe(HttpStatus.SERVICE_UNAVAILABLE);
            expect(response.body.error.database.status).toBe('down');
            expect(response.body.error.database).not.toHaveProperty('message');
        });
    });
});

import { extname, join } from 'path';
import { DataSourceOptions } from 'typeorm';
import { validate } from '~shared/validations/environment-variables.validation';

// src/ under ts-jest/ts-node, dist/ when built
const sourceRoot = join(__dirname, '..', '..');
// Match only the running file's extension: dist/ also holds *.d.ts files that a `{ts,js}` glob would load.
const extension = extname(__filename);

export function getDataSourceOptions(): DataSourceOptions {
    const env = validate(process.env);
    return {
        type: 'postgres',
        host: env.DB_HOST,
        port: env.DB_PORT,
        username: env.DB_USERNAME,
        password: env.DB_PASSWORD,
        database: env.DB_NAME,
        schema: env.WORKOUT_DB_SCHEMA,
        entities: [join(sourceRoot, `**/*.entity${extension}`)],
        migrations: [join(sourceRoot, `**/migrations/*${extension}`)],
        migrationsRun: true
    };
}

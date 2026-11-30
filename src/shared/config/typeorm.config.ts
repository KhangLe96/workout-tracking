import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource, DataSourceOptions } from 'typeorm';
import { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';
import { getDataSourceOptions } from '~shared/database/data-source-options';

export const typeOrmConfig = TypeOrmModule.forRootAsync({
    useFactory: () => getDataSourceOptions(),
    dataSourceFactory: async (options) => createDataSource(options!)
});

// TypeORM never creates a Postgres schema, and it builds the migrations table inside it, so create it first.
async function createDataSource(options: DataSourceOptions): Promise<DataSource> {
    const bootstrapDataSource = new DataSource({ ...options, entities: [], migrations: [], migrationsRun: false });
    await bootstrapDataSource.initialize();
    try {
        const { schema } = options as PostgresConnectionOptions;
        await bootstrapDataSource.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
    } finally {
        await bootstrapDataSource.destroy();
    }
    return new DataSource(options);
}

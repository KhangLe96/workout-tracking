import { DataSource } from 'typeorm';
import { getDataSourceOptions } from '~shared/database/data-source-options';

// TypeORM CLI entry point only (migration:generate / migration:run). It does not create the schema:
// boot the app once on a brand-new database first.
export default new DataSource(getDataSourceOptions());

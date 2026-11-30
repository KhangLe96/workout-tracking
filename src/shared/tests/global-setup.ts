import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';

// Runs once in Jest's parent process; no `~` imports (moduleNameMapper is not applied here).
export default async function globalSetup(): Promise<void> {
    const container = await new PostgreSqlContainer('postgres:18-alpine').start();
    (globalThis as { postgresContainer?: StartedPostgreSqlContainer }).postgresContainer = container;
    process.env.DB_HOST = container.getHost();
    process.env.DB_PORT = String(container.getPort());
    process.env.DB_USERNAME = container.getUsername();
    process.env.DB_PASSWORD = container.getPassword();
    process.env.DB_NAME = container.getDatabase();
}

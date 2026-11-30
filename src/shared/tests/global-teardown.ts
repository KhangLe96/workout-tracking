import { StartedPostgreSqlContainer } from '@testcontainers/postgresql';

export default async function globalTeardown(): Promise<void> {
    await (globalThis as { postgresContainer?: StartedPostgreSqlContainer }).postgresContainer?.stop();
}

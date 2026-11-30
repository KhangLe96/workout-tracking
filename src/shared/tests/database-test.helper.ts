import { isEmpty } from 'lodash';
import { DataSource } from 'typeorm';
import { TestHelper } from '~shared/tests/test.helper';

export class DatabaseTestHelper {
    constructor(private readonly testHelper: TestHelper) {}

    async truncateAll(): Promise<void> {
        const dataSource = await this.testHelper.getService(DataSource);
        const tablePaths = dataSource.entityMetadatas.map((metadata) => `"${metadata.schema}"."${metadata.tableName}"`);
        if (isEmpty(tablePaths)) {
            return;
        }
        await dataSource.query(`TRUNCATE ${tablePaths.join(', ')} RESTART IDENTITY CASCADE`);
    }
}

import { FactoryProvider } from '@nestjs/common';
import { DataSource, EntityManager, EntityTarget, ObjectLiteral, Repository } from 'typeorm';

// Custom repositories keep TypeORM's native (target, manager) constructor so `manager.withRepository` can rebuild them.
export function provideRepository<Entity extends ObjectLiteral>(
    repository: new (target: EntityTarget<Entity>, manager: EntityManager) => Repository<Entity>,
    entity: EntityTarget<Entity>
): FactoryProvider {
    return {
        provide: repository,
        useFactory: (dataSource: DataSource) => new repository(entity, dataSource.manager),
        inject: [DataSource]
    };
}

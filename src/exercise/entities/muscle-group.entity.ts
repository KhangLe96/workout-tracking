import { Column, Entity, PrimaryColumn, Unique } from 'typeorm';

@Entity('muscle_group')
@Unique('UQ_muscle_group_code', ['code'])
export class MuscleGroupEntity {
    @PrimaryColumn({ type: 'uuid', default: () => 'uuidv7()', primaryKeyConstraintName: 'PK_muscle_group_id' })
    id!: string;

    @Column({ type: 'varchar' })
    code!: string;
}

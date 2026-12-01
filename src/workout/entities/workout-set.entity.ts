import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { NumericColumnTransformer } from '~shared/transformers/numeric-column.transformer';
import { WorkoutEntryEntity } from '~workout/entities/workout-entry.entity';

@Entity('workout_set')
export class WorkoutSetEntity {
    @PrimaryColumn({ type: 'uuid', default: () => 'uuidv7()', primaryKeyConstraintName: 'PK_workout_set_id' })
    id!: string;

    @Index('IDX_workout_set_entryId')
    @Column({ type: 'uuid' })
    entryId!: string;

    @Column({ type: 'integer' })
    reps!: number;

    @Column({ type: 'numeric', precision: 10, scale: 3, transformer: new NumericColumnTransformer() })
    weight!: number;

    @Column({ type: 'varchar' })
    unit!: string;

    @Column({ type: 'numeric', precision: 12, scale: 6, transformer: new NumericColumnTransformer() })
    weightKg!: number;

    @ManyToOne(() => WorkoutEntryEntity, (entry) => entry.sets, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'entryId', foreignKeyConstraintName: 'FK_workout_set_entryId' })
    entry!: WorkoutEntryEntity;
}

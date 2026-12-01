import { Column, CreateDateColumn, Entity, Index, OneToMany, PrimaryColumn } from 'typeorm';
import { WorkoutSetEntity } from '~workout/entities/workout-set.entity';

@Entity('workout_entry')
@Index('IDX_workout_entry_userId_workoutDate_id', ['userId', 'workoutDate', 'id'])
@Index('IDX_workout_entry_userId_exerciseKey_workoutDate', ['userId', 'exerciseKey', 'workoutDate'])
export class WorkoutEntryEntity {
    @PrimaryColumn({ type: 'uuid', default: () => 'uuidv7()', primaryKeyConstraintName: 'PK_workout_entry_id' })
    id!: string;

    @Column({ type: 'uuid' })
    userId!: string;

    @Column({ type: 'varchar' })
    exerciseName!: string;

    @Column({ type: 'varchar' })
    exerciseKey!: string;

    // 'YYYY-MM-DD', never a Date: a Date would shift the day in non-UTC zones
    @Column({ type: 'date' })
    workoutDate!: string;

    @Column({ type: 'timestamptz', nullable: true })
    performedAt!: Date | null;

    @Column({ type: 'varchar', nullable: true })
    timezone!: string | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date;

    @OneToMany(() => WorkoutSetEntity, (set) => set.entry)
    sets!: WorkoutSetEntity[];
}

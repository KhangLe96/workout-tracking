import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryColumn } from 'typeorm';
import { ExerciseEntity } from '~exercise/entities/exercise.entity';
import { WorkoutSetEntity } from '~workout/entities/workout-set.entity';

@Entity('workout_entry')
@Index('IDX_workout_entry_userId_workoutDate_id', ['userId', 'workoutDate', 'id'])
@Index('IDX_workout_entry_userId_exerciseName_workoutDate', ['userId', 'exerciseName', 'workoutDate'])
export class WorkoutEntryEntity {
    @PrimaryColumn({ type: 'uuid', default: () => 'uuidv7()', primaryKeyConstraintName: 'PK_workout_entry_id' })
    id!: string;

    @Column({ type: 'uuid' })
    userId!: string;

    @Column({ type: 'varchar' })
    exerciseName!: string;

    // The user's local training day, fixed at write time (see WorkoutService.resolveWorkoutDate).
    // Not derived from UTC on read: the UTC day often differs from the local one (01:00 at +07:00 is the
    // previous day in UTC), and the user's timezone is unknown at read time. History and PR date ranges
    // filter on this column directly, so they can use the (userId, workoutDate, id) index.
    // 'YYYY-MM-DD', never a Date: a Date would shift the day in non-UTC zones.
    @Column({ type: 'date' })
    workoutDate!: string;

    // The UTC instant, only when the client sent a timestamp; null for a date-only entry (no instant is invented).
    @Column({ type: 'timestamptz', nullable: true })
    performedAt!: Date | null;

    // The IANA zone the client sent, kept for audit; workoutDate is already resolved with it.
    @Column({ type: 'varchar', nullable: true })
    timezone!: string | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date;

    // No ON DELETE action: a catalog exercise that has workouts cannot be deleted.
    @ManyToOne(() => ExerciseEntity)
    @JoinColumn({
        name: 'exerciseName',
        referencedColumnName: 'normalizedName',
        foreignKeyConstraintName: 'FK_workout_entry_exerciseName'
    })
    exercise!: ExerciseEntity;

    @OneToMany(() => WorkoutSetEntity, (set) => set.entry)
    sets!: WorkoutSetEntity[];
}

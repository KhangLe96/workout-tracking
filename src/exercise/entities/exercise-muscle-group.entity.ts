import { Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { ExerciseEntity } from '~exercise/entities/exercise.entity';

@Entity('exercise_muscle_group')
export class ExerciseMuscleGroupEntity {
    @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'PK_exercise_muscle_group_exerciseId_muscleGroup' })
    exerciseId!: string;

    @PrimaryColumn({ type: 'varchar', primaryKeyConstraintName: 'PK_exercise_muscle_group_exerciseId_muscleGroup' })
    muscleGroup!: string;

    @ManyToOne(() => ExerciseEntity, (exercise) => exercise.muscleGroups, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'exerciseId', foreignKeyConstraintName: 'FK_exercise_muscle_group_exerciseId' })
    exercise!: ExerciseEntity;
}

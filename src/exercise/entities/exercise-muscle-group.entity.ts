import { Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { ExerciseEntity } from '~exercise/entities/exercise.entity';
import { MuscleGroupEntity } from '~exercise/entities/muscle-group.entity';

@Entity('exercise_muscle_group')
export class ExerciseMuscleGroupEntity {
    @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'PK_exercise_muscle_group_exerciseId_muscleGroupId' })
    exerciseId!: string;

    @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'PK_exercise_muscle_group_exerciseId_muscleGroupId' })
    muscleGroupId!: string;

    @ManyToOne(() => ExerciseEntity, (exercise) => exercise.muscleGroups, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'exerciseId', foreignKeyConstraintName: 'FK_exercise_muscle_group_exerciseId' })
    exercise!: ExerciseEntity;

    // No cascade: a muscle group still mapped to an exercise cannot be deleted.
    @ManyToOne(() => MuscleGroupEntity)
    @JoinColumn({ name: 'muscleGroupId', foreignKeyConstraintName: 'FK_exercise_muscle_group_muscleGroupId' })
    muscleGroup!: MuscleGroupEntity;
}

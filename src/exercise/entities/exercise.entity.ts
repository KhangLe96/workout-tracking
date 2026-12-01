import { Column, Entity, OneToMany, PrimaryColumn, Unique } from 'typeorm';
import { ExerciseMuscleGroupEntity } from '~exercise/entities/exercise-muscle-group.entity';

@Entity('exercise')
@Unique('UQ_exercise_normalizedName', ['normalizedName'])
export class ExerciseEntity {
    @PrimaryColumn({ type: 'uuid', default: () => 'uuidv7()', primaryKeyConstraintName: 'PK_exercise_id' })
    id!: string;

    @Column({ type: 'varchar' })
    name!: string;

    @Column({ type: 'varchar' })
    normalizedName!: string;

    @OneToMany(() => ExerciseMuscleGroupEntity, (muscleGroup) => muscleGroup.exercise)
    muscleGroups!: ExerciseMuscleGroupEntity[];
}

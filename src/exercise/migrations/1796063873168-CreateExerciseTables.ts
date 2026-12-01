import { MigrationInterface, QueryRunner } from 'typeorm';

const schema = process.env.WORKOUT_DB_SCHEMA || 'workout';

export class CreateExerciseTables1796063873168 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE ${schema}."exercise_muscle_group" (
                "exerciseId" uuid NOT NULL,
                "muscleGroup" character varying NOT NULL,
                CONSTRAINT "PK_exercise_muscle_group_exerciseId_muscleGroup" PRIMARY KEY ("exerciseId", "muscleGroup")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE ${schema}."exercise" (
                "id" uuid NOT NULL DEFAULT uuidv7(),
                "name" character varying NOT NULL,
                "normalizedName" character varying NOT NULL,
                CONSTRAINT "UQ_exercise_normalizedName" UNIQUE ("normalizedName"),
                CONSTRAINT "PK_exercise_id" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            ALTER TABLE ${schema}."exercise_muscle_group"
            ADD CONSTRAINT "FK_exercise_muscle_group_exerciseId"
            FOREIGN KEY ("exerciseId")
            REFERENCES ${schema}."exercise"("id")
            ON DELETE CASCADE
            ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE ${schema}."exercise_muscle_group"
            DROP CONSTRAINT "FK_exercise_muscle_group_exerciseId"
        `);
        await queryRunner.query(`
            DROP TABLE ${schema}."exercise"
        `);
        await queryRunner.query(`
            DROP TABLE ${schema}."exercise_muscle_group"
        `);
    }
}

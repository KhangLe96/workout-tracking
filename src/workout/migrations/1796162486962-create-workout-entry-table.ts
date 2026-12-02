import { MigrationInterface, QueryRunner } from 'typeorm';

const schema = process.env.WORKOUT_DB_SCHEMA || 'workout';

export class CreateWorkoutEntryTable1796162486962 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE ${schema}."workout_entry" (
                "id" uuid NOT NULL DEFAULT uuidv7(),
                "userId" uuid NOT NULL,
                "exerciseName" character varying NOT NULL,
                "workoutDate" date NOT NULL,
                "performedAt" TIMESTAMP WITH TIME ZONE,
                "timezone" character varying,
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_workout_entry_id" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_workout_entry_userId_exerciseName_workoutDate"
            ON ${schema}."workout_entry" ("userId", "exerciseName", "workoutDate")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_workout_entry_userId_workoutDate_id"
            ON ${schema}."workout_entry" ("userId", "workoutDate", "id")
        `);
        await queryRunner.query(`
            ALTER TABLE ${schema}."workout_entry"
            ADD CONSTRAINT "FK_workout_entry_exerciseName"
            FOREIGN KEY ("exerciseName")
            REFERENCES ${schema}."exercise"("normalizedName")
            ON DELETE NO ACTION
            ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE ${schema}."workout_entry"
            DROP CONSTRAINT "FK_workout_entry_exerciseName"
        `);
        await queryRunner.query(`
            DROP INDEX ${schema}."IDX_workout_entry_userId_workoutDate_id"
        `);
        await queryRunner.query(`
            DROP INDEX ${schema}."IDX_workout_entry_userId_exerciseName_workoutDate"
        `);
        await queryRunner.query(`
            DROP TABLE ${schema}."workout_entry"
        `);
    }
}

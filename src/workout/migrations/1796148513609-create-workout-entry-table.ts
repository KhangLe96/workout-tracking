import { MigrationInterface, QueryRunner } from 'typeorm';

const schema = process.env.WORKOUT_DB_SCHEMA || 'workout';

export class CreateWorkoutEntryTable1796148513609 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE ${schema}."workout_entry" (
                "id" uuid NOT NULL DEFAULT uuidv7(),
                "userId" uuid NOT NULL,
                "exerciseName" character varying NOT NULL,
                "exerciseKey" character varying NOT NULL,
                "workoutDate" date NOT NULL,
                "performedAt" TIMESTAMP WITH TIME ZONE,
                "timezone" character varying,
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_workout_entry_id" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_workout_entry_userId_exerciseKey_workoutDate"
            ON ${schema}."workout_entry" ("userId", "exerciseKey", "workoutDate")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_workout_entry_userId_workoutDate_id"
            ON ${schema}."workout_entry" ("userId", "workoutDate", "id")
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            DROP INDEX ${schema}."IDX_workout_entry_userId_workoutDate_id"
        `);
        await queryRunner.query(`
            DROP INDEX ${schema}."IDX_workout_entry_userId_exerciseKey_workoutDate"
        `);
        await queryRunner.query(`
            DROP TABLE ${schema}."workout_entry"
        `);
    }
}

import { MigrationInterface, QueryRunner } from 'typeorm';

const schema = process.env.WORKOUT_DB_SCHEMA || 'workout';

export class CreateWorkoutSetTable1796162493012 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE ${schema}."workout_set" (
                "id" uuid NOT NULL DEFAULT uuidv7(),
                "entryId" uuid NOT NULL,
                "reps" integer NOT NULL,
                "weight" numeric(10,3) NOT NULL,
                "unit" character varying NOT NULL,
                "weightKg" numeric(12,6) NOT NULL,
                CONSTRAINT "PK_workout_set_id" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_workout_set_entryId"
            ON ${schema}."workout_set" ("entryId")
        `);
        await queryRunner.query(`
            ALTER TABLE ${schema}."workout_set"
            ADD CONSTRAINT "FK_workout_set_entryId"
            FOREIGN KEY ("entryId")
            REFERENCES ${schema}."workout_entry"("id")
            ON DELETE CASCADE
            ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE ${schema}."workout_set"
            DROP CONSTRAINT "FK_workout_set_entryId"
        `);
        await queryRunner.query(`
            DROP INDEX ${schema}."IDX_workout_set_entryId"
        `);
        await queryRunner.query(`
            DROP TABLE ${schema}."workout_set"
        `);
    }
}

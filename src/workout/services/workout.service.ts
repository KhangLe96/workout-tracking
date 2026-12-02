import { Injectable } from '@nestjs/common';
import { groupBy, isEmpty, isNil, toLower, trim } from 'lodash';
import { DataSource } from 'typeorm';
import { ExerciseMetadataType } from '~exercise/types/exercise-metadata.type';
import { normalizeExerciseName } from '~exercise/helpers/exercise-name.helper';
import { ExerciseService } from '~exercise/services/exercise.service';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';
import { DomainException } from '~shared/exceptions/domain.exception';
import { UnitConversionService } from '~unit/services/unit-conversion.service';
import { CALENDAR_DATE_PATTERN } from '~workout/constants/workout.constant';
import { WorkoutEntryEntity } from '~workout/entities/workout-entry.entity';
import { WorkoutSetEntity } from '~workout/entities/workout-set.entity';
import { WorkoutEntryRepository } from '~workout/repositories/workout-entry.repository';
import { WorkoutSetRepository } from '~workout/repositories/workout-set.repository';
import { GetHistoryParamsType } from '~workout/types/get-history-params.type';
import { HistoryPageType } from '~workout/types/history-page.type';
import { LogWorkoutParamsType } from '~workout/types/log-workout-params.type';
import { WorkoutEntryWithExerciseType } from '~workout/types/workout-entry-with-exercise.type';

@Injectable()
export class WorkoutService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly workoutEntryRepository: WorkoutEntryRepository,
        private readonly workoutSetRepository: WorkoutSetRepository,
        private readonly exerciseService: ExerciseService,
        private readonly unitConversionService: UnitConversionService
    ) {}

    async logWorkout(params: LogWorkoutParamsType): Promise<WorkoutEntryWithExerciseType[]> {
        // Checked before the transaction so an unknown name is a 400, not an FK violation (500).
        const exerciseByName = await this.exerciseService.resolveMetadata(
            params.entries.map((entry) => normalizeExerciseName(entry.exerciseName))
        );
        this.assertExercisesExist(params, exerciseByName);

        const entries = await this.dataSource.transaction(async (manager) => {
            const entryRepository = manager.withRepository(this.workoutEntryRepository);
            const setRepository = manager.withRepository(this.workoutSetRepository);

            const savedEntries = await entryRepository.insertMany(
                params.entries.map((entry) => this.buildEntry(params, entry))
            );
            const savedSets = await setRepository.insertMany(
                savedEntries.flatMap((savedEntry, index) =>
                    params.entries[index].sets.map((set) => this.buildSet(savedEntry.id, set))
                )
            );
            const setsByEntryId = groupBy(savedSets, (set) => set.entryId);
            return savedEntries.map((savedEntry) => ({ ...savedEntry, sets: setsByEntryId[savedEntry.id] }));
        });

        return entries.map((entry) => ({
            entry,
            exercise: exerciseByName.get(entry.exerciseName) as ExerciseMetadataType
        }));
    }

    private assertExercisesExist(
        params: LogWorkoutParamsType,
        exerciseByName: Map<string, ExerciseMetadataType>
    ): void {
        const details = params.entries.flatMap((entry, index) =>
            exerciseByName.has(normalizeExerciseName(entry.exerciseName))
                ? []
                : [
                      {
                          field: `entries[${index}].exerciseName`,
                          issue: `Unknown exercise '${entry.exerciseName}'`,
                          code: ErrorCodeEnum.VALIDATION_ERROR
                      }
                  ]
        );
        if (!isEmpty(details)) {
            throw new DomainException(ErrorCodeEnum.VALIDATION_ERROR, 'Request validation failed.', details);
        }
    }

    private buildEntry(
        params: LogWorkoutParamsType,
        entry: LogWorkoutParamsType['entries'][number]
    ): WorkoutEntryEntity {
        return this.workoutEntryRepository.create({
            userId: params.userId,
            exerciseName: normalizeExerciseName(entry.exerciseName),
            // The DTO guarantees one of the two dates is set.
            ...this.resolveWorkoutDate((entry.date ?? params.date) as string, params.timezone),
            timezone: params.timezone ?? null
        });
    }

    private buildSet(entryId: string, set: LogWorkoutParamsType['entries'][number]['sets'][number]): WorkoutSetEntity {
        return this.workoutSetRepository.create({
            entryId,
            reps: set.reps,
            weight: set.weight,
            unit: set.unit,
            weightKg: this.unitConversionService.toKg(set.weight, set.unit)
        });
    }

    // The local training day is resolved here, at write time, because only the request carries the client's
    // offset or timezone:
    // - '2026-11-24' -> stored as is, performedAt null.
    // - '2026-11-25T01:00:00+07:00' + 'America/Los_Angeles' -> the instant's day in that zone: '2026-11-24'.
    // - '2026-11-25T01:00:00+07:00' without timezone -> the day in the timestamp's own offset: '2026-11-25'.
    // performedAt is the same UTC instant (2026-11-24T18:00:00Z) in both timestamp cases.
    private resolveWorkoutDate(
        date: string,
        timezone: string | undefined
    ): Pick<WorkoutEntryEntity, 'workoutDate' | 'performedAt'> {
        if (CALENDAR_DATE_PATTERN.test(date)) {
            return { workoutDate: date, performedAt: null };
        }
        const performedAt = new Date(date);
        // Without a timezone, the local day in the timestamp's own offset is its date part.
        const workoutDate = timezone ? this.formatDateInTimeZone(performedAt, timezone) : date.slice(0, 10);
        return { workoutDate, performedAt };
    }

    private formatDateInTimeZone(instant: Date, timezone: string): string {
        // en-CA formats as YYYY-MM-DD
        return new Intl.DateTimeFormat('en-CA', {
            timeZone: timezone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).format(instant);
    }

    async getHistory(params: GetHistoryParamsType): Promise<HistoryPageType> {
        const [entries, total] = await this.workoutEntryRepository.findHistoryPage({
            userId: params.userId,
            exerciseName: isNil(params.exercise) ? undefined : normalizeExerciseName(params.exercise),
            from: params.from,
            to: params.to,
            muscleGroup: isNil(params.muscleGroup) ? undefined : toLower(trim(params.muscleGroup)),
            offset: (params.page - 1) * params.limit,
            limit: params.limit
        });
        if (isEmpty(entries)) {
            return { entries: [], total };
        }

        const sets = await this.workoutSetRepository.findByEntryIds(entries.map((entry) => entry.id));
        const setsByEntryId = groupBy(sets, (set) => set.entryId);
        const exerciseByName = await this.exerciseService.resolveMetadata(entries.map((entry) => entry.exerciseName));

        return {
            entries: entries.map((entry) => ({
                entry: { ...entry, sets: setsByEntryId[entry.id] ?? [] },
                exercise: exerciseByName.get(entry.exerciseName) as ExerciseMetadataType
            })),
            total
        };
    }
}

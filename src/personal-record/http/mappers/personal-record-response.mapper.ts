import { Injectable } from '@nestjs/common';
import { isNil, mapValues, round } from 'lodash';
import { PersonalRecordRangeResponseDto } from '~personal-record/http/dto/personal-record-range-response.dto';
import { PersonalRecordResponseDto } from '~personal-record/http/dto/personal-record-response.dto';
import { PersonalRecordRangeType } from '~personal-record/types/personal-record-range.type';
import { PersonalRecordResultType } from '~personal-record/types/personal-record-result.type';
import { UnitConversionService } from '~unit/services/unit-conversion.service';

@Injectable()
export class PersonalRecordResponseMapper {
    constructor(private readonly unitConversionService: UnitConversionService) {}

    // Conversion and rounding happen only here. Deltas come from the unrounded kg values, so they can differ by 0.01
    // from subtracting the displayed numbers.
    toResponse(result: PersonalRecordResultType, unit: string): PersonalRecordResponseDto {
        const { current, comparison } = result;
        const message = this.buildMessage(result);
        return {
            data: {
                current: this.toRange(current, unit),
                ...(!isNil(comparison) && {
                    comparison: {
                        ...this.toRange(comparison, unit),
                        delta: mapValues(comparison.delta, ({ absoluteKg, percentage }) => ({
                            absolute: isNil(absoluteKg) ? null : this.convert(absoluteKg, unit),
                            percentage: isNil(percentage) ? null : round(percentage, 2)
                        }))
                    }
                })
            },
            meta: { unit, ...(!isNil(message) && { message }) }
        };
    }

    private buildMessage({ current, comparison }: PersonalRecordResultType): string | undefined {
        const isCurrentEmpty = this.isEmptyRange(current);
        const isComparisonEmpty = !isNil(comparison) && this.isEmptyRange(comparison);
        if (isCurrentEmpty && isComparisonEmpty) {
            return 'No entries for this exercise in the current and comparison ranges.';
        }
        if (isCurrentEmpty) {
            return 'No entries for this exercise in the current range.';
        }
        return isComparisonEmpty ? 'No entries for this exercise in the comparison range.' : undefined;
    }

    // Any set in a range gives all three records, so one metric is enough to check.
    private isEmptyRange({ records }: PersonalRecordRangeType): boolean {
        return isNil(records.maxWeight);
    }

    private toRange({ from, to, records }: PersonalRecordRangeType, unit: string): PersonalRecordRangeResponseDto {
        return {
            range: { from: from ?? null, to: to ?? null },
            records: mapValues(records, (row) =>
                isNil(row)
                    ? null
                    : {
                          value: this.convert(row.valueKg, unit),
                          unit,
                          reps: row.reps,
                          weight: this.convert(row.weightKg, unit),
                          date: row.date,
                          entryId: row.entryId
                      }
            )
        };
    }

    private convert(weightKg: number, unit: string): number {
        return round(this.unitConversionService.fromKg(weightKg, unit), 2);
    }
}

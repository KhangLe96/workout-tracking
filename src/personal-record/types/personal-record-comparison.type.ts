import { PersonalRecordDeltaType } from '~personal-record/types/personal-record-delta.type';
import { PersonalRecordRangeType } from '~personal-record/types/personal-record-range.type';
import { PersonalRecordMetricEnum } from '~workout/enums/personal-record-metric.enum';

export type PersonalRecordComparisonType = PersonalRecordRangeType & {
    delta: Record<PersonalRecordMetricEnum, PersonalRecordDeltaType>;
};

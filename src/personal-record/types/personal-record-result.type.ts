import { PersonalRecordComparisonType } from '~personal-record/types/personal-record-comparison.type';
import { PersonalRecordRangeType } from '~personal-record/types/personal-record-range.type';

export type PersonalRecordResultType = {
    current: PersonalRecordRangeType;
    comparison?: PersonalRecordComparisonType;
};

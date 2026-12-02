import { PersonalRecordComparisonType } from '~workout/types/personal-record-comparison.type';
import { PersonalRecordRangeType } from '~workout/types/personal-record-range.type';

export type PersonalRecordResultType = {
    current: PersonalRecordRangeType;
    comparison?: PersonalRecordComparisonType;
};

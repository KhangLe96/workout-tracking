import { PersonalRecordSetType } from '~personal-record/types/personal-record-set.type';

export type PersonalRecordRangeType = {
    from?: string;
    to?: string;
    records: PersonalRecordSetType;
};

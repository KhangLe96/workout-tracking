import { PersonalRecordMetricEnum } from '~workout/enums/personal-record-metric.enum';
import { PersonalRecordRowType } from '~workout/types/personal-record-row.type';

export type PersonalRecordSetType = Record<PersonalRecordMetricEnum, PersonalRecordRowType | null>;

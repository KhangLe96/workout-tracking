import { PersonalRecordMetricEnum } from '~workout/enums/personal-record-metric.enum';

export type PersonalRecordRowType = {
    metric: PersonalRecordMetricEnum;
    valueKg: number;
    reps: number;
    weightKg: number;
    date: string;
    entryId: string;
};

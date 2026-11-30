import { ErrorCodeEnum } from '~shared/enums/error-code.enum';

export type ErrorDetailType = {
    field: string;
    issue: string;
    code: ErrorCodeEnum;
};

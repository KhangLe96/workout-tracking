import { ErrorCodeEnum } from '~shared/enums/error-code.enum';
import { ErrorDetailType } from '~shared/types/error-detail.type';

export type ErrorResponseType = {
    error: {
        code: ErrorCodeEnum;
        message: string;
        details: ErrorDetailType[];
        requestId: string;
    };
};

import { ARRAY_MAX_SIZE, ValidationError } from 'class-validator';
import { isEmpty } from 'lodash';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';
import { DomainException } from '~shared/exceptions/domain.exception';
import { ErrorDetailType } from '~shared/types/error-detail.type';

export function validationExceptionFactory(errors: ValidationError[]): DomainException {
    const details = errors.flatMap((error) => flattenError(error, ''));

    if (details.some((detail) => detail.code === ErrorCodeEnum.PAYLOAD_TOO_LARGE)) {
        return new DomainException(ErrorCodeEnum.PAYLOAD_TOO_LARGE, 'Request body is too large.', details);
    }
    if (!isEmpty(details) && details.every((detail) => detail.code === ErrorCodeEnum.UNSUPPORTED_UNIT)) {
        return new DomainException(ErrorCodeEnum.UNSUPPORTED_UNIT, 'Request contains an unsupported unit.', details);
    }
    if (!isEmpty(details) && details.every((detail) => detail.code === ErrorCodeEnum.INVALID_DATE_RANGE)) {
        return new DomainException(ErrorCodeEnum.INVALID_DATE_RANGE, 'Date range is invalid.', details);
    }
    return new DomainException(ErrorCodeEnum.VALIDATION_ERROR, 'Request validation failed.', details);
}

function flattenError(error: ValidationError, parentPath: string): ErrorDetailType[] {
    const path = buildPath(parentPath, error.property);
    const ownDetails = isEmpty(error.constraints) ? [] : [toDetail(error, path)];
    const childDetails = (error.children ?? []).flatMap((child) => flattenError(child, path));
    return [...ownDetails, ...childDetails];
}

function buildPath(parentPath: string, property: string): string {
    if (/^\d+$/.test(property)) {
        return `${parentPath}[${property}]`;
    }
    return isEmpty(parentPath) ? property : `${parentPath}.${property}`;
}

function toDetail(error: ValidationError, field: string): ErrorDetailType {
    const constraints = error.constraints ?? {};
    const [firstConstraintName] = Object.keys(constraints);
    return {
        field,
        issue: Object.values(constraints).join('; '),
        code: resolveDetailCode(error, firstConstraintName)
    };
}

function resolveDetailCode(error: ValidationError, constraintName: string): ErrorCodeEnum {
    const contextCode: ErrorCodeEnum | undefined = error.contexts?.[constraintName]?.errorCode;
    if (contextCode) {
        return contextCode;
    }
    return constraintName === ARRAY_MAX_SIZE ? ErrorCodeEnum.PAYLOAD_TOO_LARGE : ErrorCodeEnum.VALIDATION_ERROR;
}

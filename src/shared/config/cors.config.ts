import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { trim } from 'lodash';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';
import { DomainException } from '~shared/exceptions/domain.exception';
import { convertToRegexWhiteList } from '~shared/helpers/array.helper';

export function buildCorsOptions(whitelistDomains: string): CorsOptions {
    const regexWhiteListDomains = convertToRegexWhiteList(whitelistDomains.split(',').map((domain) => trim(domain)));

    return {
        origin: (requestOrigin, callback) => {
            if (!requestOrigin) {
                return callback(null, true);
            }

            const origin = requestOrigin.replace('https://', '').replace('http://', '');
            const isValidOrigin = regexWhiteListDomains.some((regex) => regex.test(origin));
            if (isValidOrigin) {
                return callback(null, true);
            }

            return callback(
                new DomainException(ErrorCodeEnum.CORS_ORIGIN_NOT_ALLOWED, 'Origin is not allowed.'),
                false
            );
        }
    };
}

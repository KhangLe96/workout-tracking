import 'reflect-metadata';
import { validate } from '~shared/config/environment-variables';
import { LogLevelEnum } from '~shared/enums/log-level.enum';
import { NodeEnvironmentEnum } from '~shared/enums/node-environment.enum';

describe('validate (environment variables)', () => {
    it('throws naming PORT when PORT is not numeric', () => {
        expect(() => validate({ PORT: 'abc' })).toThrow(/PORT/);
    });

    it('throws naming LOG_LEVEL when LOG_LEVEL is unknown', () => {
        expect(() => validate({ LOG_LEVEL: 'loud' })).toThrow(/LOG_LEVEL/);
    });

    it('returns the defaults for an empty config', () => {
        expect(validate({})).toEqual({
            NODE_ENV: NodeEnvironmentEnum.PRODUCTION,
            PORT: 3000,
            LOG_LEVEL: LogLevelEnum.INFO,
            BODY_LIMIT: '1mb',
            THROTTLE_TTL: 60000,
            THROTTLE_LIMIT: 100,
            WHITELIST_DOMAINS: 'localhost:*'
        });
    });

    it('converts numeric strings', () => {
        expect(validate({ PORT: '8080', THROTTLE_LIMIT: '5' })).toMatchObject({ PORT: 8080, THROTTLE_LIMIT: 5 });
    });
});

import { convertToRegexWhiteList } from '~shared/helpers/array.helper';

function isAllowed(whiteList: string[], origin: string): boolean {
    return convertToRegexWhiteList(whiteList).some((regex) => regex.test(origin));
}

describe('convertToRegexWhiteList', () => {
    it('matches an exact host', () => {
        expect(isAllowed(['example.com'], 'example.com')).toBe(true);
        expect(isAllowed(['example.com'], 'other.com')).toBe(false);
    });

    it('treats * after a colon as a port wildcard', () => {
        expect(isAllowed(['localhost:*'], 'localhost:4200')).toBe(true);
        expect(isAllowed(['localhost:*'], 'localhost')).toBe(false);
    });

    it('treats *. as a subdomain wildcard', () => {
        expect(isAllowed(['*.allowed.test'], 'api.allowed.test')).toBe(true);
        expect(isAllowed(['*.allowed.test'], 'a.b.allowed.test')).toBe(true);
        expect(isAllowed(['*.allowed.test'], 'allowed.test.evil.com')).toBe(false);
    });

    it('treats dots as literal characters', () => {
        expect(isAllowed(['example.com'], 'exampleXcom')).toBe(false);
    });

    it('does not allow partial matches', () => {
        expect(isAllowed(['example.com'], 'evil-example.com')).toBe(false);
        expect(isAllowed(['example.com'], 'example.com.evil.net')).toBe(false);
    });

    it('returns one regex per entry', () => {
        expect(convertToRegexWhiteList(['a.com', 'b.com'])).toHaveLength(2);
    });
});

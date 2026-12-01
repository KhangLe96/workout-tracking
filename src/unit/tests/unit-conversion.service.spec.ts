import { UnitConversionService } from '~unit/services/unit-conversion.service';

describe('UnitConversionService', () => {
    const service = new UnitConversionService();

    it('converts to kilograms', () => {
        expect(service.toKg(100, 'lb')).toBeCloseTo(45.359237, 6);
        expect(service.toKg(100, 'kg')).toBe(100);
    });

    it.each([0, 1, 100, 225, 999.999])('round-trips %p lb within 0.001', (weight) => {
        expect(Math.abs(service.fromKg(service.toKg(weight, 'lb'), 'lb') - weight)).toBeLessThan(0.001);
    });

    it('round-trips 45.359237 kg back to 100 lb', () => {
        expect(service.fromKg(45.359237, 'lb')).toBeCloseTo(100, 3);
    });

    it('recognises only registered unit codes', () => {
        expect(service.isSupported('kg')).toBe(true);
        expect(service.isSupported('lb')).toBe(true);
        expect(service.isSupported('stn')).toBe(false);
        expect(service.isSupported('KG')).toBe(false);
        expect(service.isSupported('constructor')).toBe(false);
    });

    it('lists the supported codes', () => {
        expect(service.supportedCodes()).toEqual(['kg', 'lb']);
    });

    it('throws for an unsupported unit', () => {
        expect(() => service.toKg(1, 'stn')).toThrow("Unsupported unit 'stn'");
    });
});

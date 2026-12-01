import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UnitConversionService } from '~unit/services/unit-conversion.service';
import { IsSupportedUnit } from '~unit/validators/is-supported-unit.validator';

// Adding a unit must only require a registry entry: services and validators are imported unchanged.
jest.mock('~unit/constants/unit-registry.constant', () => {
    const registry = {
        ...jest.requireActual('~unit/constants/unit-registry.constant').UNIT_REGISTRY,
        stone: 6.35029318
    };
    return { UNIT_REGISTRY: registry, SUPPORTED_UNIT_CODES: Object.keys(registry) };
});

class WeightInput {
    @IsSupportedUnit()
    unit!: string;
}

describe('Unit registry extension', () => {
    const service = new UnitConversionService();

    it('converts and round-trips a newly registered unit', () => {
        expect(service.isSupported('stone')).toBe(true);
        expect(service.toKg(1, 'stone')).toBeCloseTo(6.35029318, 8);
        expect(service.fromKg(service.toKg(12.5, 'stone'), 'stone')).toBeCloseTo(12.5, 6);
    });

    it('validates a newly registered unit', () => {
        expect(validateSync(plainToInstance(WeightInput, { unit: 'stone' }))).toHaveLength(0);

        const [error] = validateSync(plainToInstance(WeightInput, { unit: 'stn' }));
        expect(error.constraints?.isSupportedUnit).toBe("Unsupported unit 'stn'. Supported: kg, lb, stone");
    });
});

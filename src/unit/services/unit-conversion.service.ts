import { Injectable } from '@nestjs/common';
import { SUPPORTED_UNIT_CODES, UNIT_REGISTRY } from '~unit/constants/unit-registry.constant';

@Injectable()
export class UnitConversionService {
    toKg(weight: number, unit: string): number {
        return weight * this.getFactor(unit);
    }

    fromKg(weightKg: number, unit: string): number {
        return weightKg / this.getFactor(unit);
    }

    // `includes` rather than `in`/lookup: those accept Object.prototype keys such as 'constructor'.
    isSupported(unit: string): boolean {
        return SUPPORTED_UNIT_CODES.includes(unit);
    }

    supportedCodes(): string[] {
        return [...SUPPORTED_UNIT_CODES];
    }

    private getFactor(unit: string): number {
        if (!this.isSupported(unit)) {
            throw new Error(`Unsupported unit '${unit}'`);
        }
        return UNIT_REGISTRY[unit];
    }
}

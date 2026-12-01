import { Module } from '@nestjs/common';
import { UnitConversionService } from '~unit/services/unit-conversion.service';

@Module({
    providers: [UnitConversionService],
    exports: [UnitConversionService]
})
export class UnitModule {}

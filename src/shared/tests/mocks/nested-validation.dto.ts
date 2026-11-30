import { Type } from 'class-transformer';
import { ArrayMaxSize, IsIn, IsString, ValidateNested } from 'class-validator';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';

export class NestedSetFixtureDto {
    @IsString()
    @IsIn(['kg', 'lb'])
    unit!: string;
}

export class NestedEntryFixtureDto {
    @ValidateNested({ each: true })
    @Type(() => NestedSetFixtureDto)
    sets!: NestedSetFixtureDto[];
}

export class NestedWorkoutFixtureDto {
    @ValidateNested({ each: true })
    @Type(() => NestedEntryFixtureDto)
    entries!: NestedEntryFixtureDto[];
}

export class UnsupportedUnitFixtureDto {
    @IsIn(['kg'], { context: { errorCode: ErrorCodeEnum.UNSUPPORTED_UNIT } })
    unit!: string;

    @IsString()
    name!: string;
}

export class LimitedEntriesFixtureDto {
    @ArrayMaxSize(2)
    items!: number[];
}

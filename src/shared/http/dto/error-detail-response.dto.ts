import { ApiProperty } from '@nestjs/swagger';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';

export class ErrorDetailResponseDto {
    @ApiProperty({ example: 'entries[1].sets[0].unit' })
    field!: string;

    @ApiProperty({ example: 'unit must be one of the following values: kg, lb' })
    issue!: string;

    @ApiProperty({ enum: ErrorCodeEnum, enumName: 'ErrorCodeEnum', example: ErrorCodeEnum.VALIDATION_ERROR })
    code!: ErrorCodeEnum;
}

import { ApiProperty } from '@nestjs/swagger';
import { ErrorBodyResponseDto } from '~shared/http/dto/error-body-response.dto';

export class ErrorResponseDto {
    @ApiProperty({ type: ErrorBodyResponseDto })
    error!: ErrorBodyResponseDto;
}

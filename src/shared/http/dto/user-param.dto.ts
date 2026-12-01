import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class UserParamDto {
    @ApiProperty({ format: 'uuid' })
    @IsUUID('all')
    userId!: string;
}

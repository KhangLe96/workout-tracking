import { plainToInstance } from 'class-transformer';
import { IsEnum, IsInt, IsNotEmpty, IsString, Matches, Max, Min, validateSync } from 'class-validator';
import { LogLevelEnum } from '~shared/enums/log-level.enum';
import { NodeEnvironmentEnum } from '~shared/enums/node-environment.enum';

export class EnvironmentVariablesValidation {
    @IsEnum(NodeEnvironmentEnum)
    NODE_ENV: NodeEnvironmentEnum = NodeEnvironmentEnum.PRODUCTION;

    @IsInt()
    @Min(1)
    @Max(65535)
    PORT: number = 3000;

    @IsEnum(LogLevelEnum)
    LOG_LEVEL: LogLevelEnum = LogLevelEnum.INFO;

    @Matches(/^\d+(b|kb|mb)$/i)
    BODY_LIMIT: string = '1mb';

    @IsInt()
    @Min(1)
    THROTTLE_TTL: number = 60000;

    @IsInt()
    @Min(1)
    THROTTLE_LIMIT: number = 100;

    @IsInt()
    @Min(1)
    MAX_ENTRIES_PER_REQUEST: number = 50;

    @IsInt()
    @Min(1)
    MAX_SETS_PER_ENTRY: number = 20;

    // comma-separated; split in cors.config
    @IsString()
    @IsNotEmpty()
    WHITELIST_DOMAINS: string = 'localhost:*';

    @IsString()
    @IsNotEmpty()
    DB_HOST: string = 'localhost';

    @IsInt()
    @Min(1)
    @Max(65535)
    DB_PORT: number = 5432;

    @IsString()
    @IsNotEmpty()
    DB_USERNAME: string = 'postgres';

    @IsString()
    @IsNotEmpty()
    DB_PASSWORD!: string;

    @IsString()
    @IsNotEmpty()
    DB_NAME: string = 'workout_tracking';

    @Matches(/^[a-z_][a-z0-9_]*$/)
    WORKOUT_DB_SCHEMA: string = 'workout';
}

export function validate(config: Record<string, unknown>): EnvironmentVariablesValidation {
    const validatedConfig = plainToInstance(EnvironmentVariablesValidation, config, { enableImplicitConversion: true });
    const errors = validateSync(validatedConfig, { skipMissingProperties: false });

    if (errors.length > 0) {
        const messages = errors.map(
            (error) =>
                `Invalid environment variable ${error.property}: ${Object.values(error.constraints ?? {}).join('; ')}`
        );
        throw new Error(messages.join('\n'));
    }

    return validatedConfig;
}

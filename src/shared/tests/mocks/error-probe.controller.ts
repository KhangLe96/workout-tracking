import { Body, Controller, Get, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

@Controller('__test')
export class ErrorProbeController {
    @Get('boom')
    boom(): never {
        throw new Error('SELECT secret FROM internal');
    }

    @Get('throttled')
    @Throttle({ default: { limit: 2, ttl: 60000 } })
    throttled(): object {
        return {};
    }

    @Post('echo')
    echo(@Body() body: unknown): unknown {
        return body;
    }

    @Get('users/:userId/probe')
    probe(): object {
        return {};
    }
}

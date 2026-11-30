import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ErrorResponseDto } from '~shared/http/dto/error-response.dto';

export function setupSwagger(app: NestExpressApplication): void {
    const config = new DocumentBuilder().setTitle('Workout Tracking API').setVersion('1.0').build();
    const document = SwaggerModule.createDocument(app, config, { extraModels: [ErrorResponseDto] });
    SwaggerModule.setup('api/docs', app, document);
}

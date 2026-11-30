import { Type } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '~app.module';
import { configureApp } from '~shared/config/app-setup.config';
import { TestHelperOptionsType } from '~shared/types/test-helper-options.type';

export class TestHelper {
    public app!: NestExpressApplication;
    public httpService: any;
    private moduleFixture!: TestingModule;
    private testHelperModules: { [_: string]: any } = {};

    async initialize(options?: TestHelperOptionsType): Promise<void> {
        let moduleBuilder = Test.createTestingModule({
            imports: [AppModule],
            controllers: options?.controllers ?? []
        });
        if (options?.overrideBuilder) {
            moduleBuilder = options.overrideBuilder(moduleBuilder);
        }
        this.moduleFixture = await moduleBuilder.compile();

        this.app = this.moduleFixture.createNestApplication<NestExpressApplication>({
            bodyParser: false,
            bufferLogs: true
        });
        configureApp(this.app);
        await this.app.init();

        this.httpService = this.app.getHttpServer();
    }

    async close(): Promise<void> {
        await this.app.close();
    }

    getService<T>(service: Type<T>): Promise<T> {
        return this.moduleFixture.get(service, { strict: false });
    }

    getTestHelperModule<T>(testHelperModule: new (t: TestHelper) => T): T {
        if (!this.testHelperModules[testHelperModule.name]) {
            this.testHelperModules[testHelperModule.name] = new testHelperModule(this);
        }
        return this.testHelperModules[testHelperModule.name];
    }

    get(url: string): request.Test {
        return request(this.httpService).get(url);
    }

    post(url: string): request.Test {
        return request(this.httpService).post(url);
    }
}

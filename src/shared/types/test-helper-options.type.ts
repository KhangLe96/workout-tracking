import { Type } from '@nestjs/common';
import { TestingModuleBuilder } from '@nestjs/testing';

export type TestHelperOptionsType = {
    overrideBuilder?: (builder: TestingModuleBuilder) => TestingModuleBuilder;
    controllers?: Type<unknown>[];
};

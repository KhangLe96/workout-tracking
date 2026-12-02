import { Module } from '@nestjs/common';
import { PersonalRecordController } from '~personal-record/http/controllers/personal-record.controller';
import { PersonalRecordResponseMapper } from '~personal-record/http/mappers/personal-record-response.mapper';
import { PersonalRecordService } from '~personal-record/services/personal-record.service';
import { UnitModule } from '~unit/unit.module';
import { WorkoutModule } from '~workout/workout.module';

@Module({
    imports: [WorkoutModule, UnitModule],
    controllers: [PersonalRecordController],
    providers: [PersonalRecordService, PersonalRecordResponseMapper]
})
export class PersonalRecordModule {}

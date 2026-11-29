import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminModule } from './admin/admin.module';
import { ClientsModule } from './clients/clients.module';
import { LandingModule } from './landing/landing.module';
import { NewsModule } from './news/news.module';
import { SchedulerModule } from './scheduler/scheduler.module';
import { SettingsModule } from './settings/settings.module';
import { ActivityLogModule } from './signals/activity-log.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.getOrThrow<string>('DATABASE_URL'),
        autoLoadEntities: true,
        // Small single-instance app: the schema is kept in sync with the entities on boot.
        synchronize: true,
      }),
    }),
    ScheduleModule.forRoot(),
    SettingsModule,
    ActivityLogModule,
    SchedulerModule,
    AdminModule,
    ClientsModule,
    LandingModule,
    NewsModule,
  ],
})
export class AppModule {}

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DatabaseModule } from '@optimistic-tanuki/database';
import loadConfig from '../config';
import { SanctuarySyncAccount } from '../entities';
import { AppController } from './app.controller';
import loadDatabase from './loadDatabase';
import { SanctuarySyncService } from './sanctuary-sync.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [loadConfig] }),
    DatabaseModule.register({ name: 'sanctuary_sync', factory: loadDatabase }),
  ],
  controllers: [AppController],
  providers: [
    SanctuarySyncService,
    {
      provide: getRepositoryToken(SanctuarySyncAccount),
      useFactory: (dataSource: DataSource) =>
        dataSource.getRepository(SanctuarySyncAccount),
      inject: ['SANCTUARY_SYNC_CONNECTION'],
    },
  ],
})
export class AppModule {}

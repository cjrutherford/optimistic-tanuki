import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DatabaseModule } from '@optimistic-tanuki/database';
import loadConfig from '../config';
import {
  StatocystAccount,
  StatocystDevice,
  StatocystLibrary,
} from '../entities';
import { AppController } from './app.controller';
import loadDatabase from './loadDatabase';
import { AdminService } from './services/admin.service';
import { AccountService } from './services/account.service';
import { DeviceService } from './services/device.service';
import { LibraryService } from './services/library.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [loadConfig],
    }),
    DatabaseModule.register({
      name: 'statocyst',
      factory: loadDatabase,
    }),
  ],
  controllers: [AppController],
  providers: [
    AccountService,
    DeviceService,
    LibraryService,
    AdminService,
    {
      provide: getRepositoryToken(StatocystAccount),
      useFactory: (ds: DataSource) => ds.getRepository(StatocystAccount),
      inject: ['STATOCYST_CONNECTION'],
    },
    {
      provide: getRepositoryToken(StatocystDevice),
      useFactory: (ds: DataSource) => ds.getRepository(StatocystDevice),
      inject: ['STATOCYST_CONNECTION'],
    },
    {
      provide: getRepositoryToken(StatocystLibrary),
      useFactory: (ds: DataSource) => ds.getRepository(StatocystLibrary),
      inject: ['STATOCYST_CONNECTION'],
    },
  ],
})
export class AppModule {}

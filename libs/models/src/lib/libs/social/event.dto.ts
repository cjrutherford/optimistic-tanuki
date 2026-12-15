import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsDateString,
  IsEnum,
  IsNumber,
  IsArray,
  IsUUID,
} from 'class-validator';

export enum EventStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  CANCELLED = 'cancelled',
  COMPLETED = 'completed',
}

export enum EventPrivacy {
  PUBLIC = 'public',
  PRIVATE = 'private',
  COMMUNITY = 'community',
}

export class CreateEventDto {
  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ format: 'date-time' })
  @IsDateString()
  startDate: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  location?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  locationUrl?: string;

  @ApiPropertyOptional({ enum: EventPrivacy })
  @IsOptional()
  @IsEnum(EventPrivacy)
  privacy?: EventPrivacy;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  communityId?: string;

  @ApiProperty({ description: 'The gateway uses the signed-in profile.' })
  @IsString()
  profileId: string;

  @ApiProperty({ description: 'The gateway uses the signed-in user.' })
  @IsString()
  userId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  coverImageUrl?: string;
}

export class UpdateEventDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  location?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  locationUrl?: string;

  @ApiPropertyOptional({ enum: EventPrivacy })
  @IsOptional()
  @IsEnum(EventPrivacy)
  privacy?: EventPrivacy;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  communityId?: string;

  @ApiPropertyOptional({ enum: EventStatus })
  @IsOptional()
  @IsEnum(EventStatus)
  status?: EventStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  coverImageUrl?: string;
}

export class EventDto {
  id: string;
  title: string;
  description: string;
  startDate: Date;
  endDate: Date;
  location: string;
  locationUrl: string;
  privacy: EventPrivacy;
  communityId: string;
  profileId: string;
  userId: string;
  status: EventStatus;
  attendeeCount: number;
  attendeeIds: string[];
  coverImageUrl: string;
  createdAt: Date;
  updatedAt: Date;
}

export class AttendEventDto {
  @IsString()
  eventId: string;

  @IsString()
  userId: string;

  @IsString()
  profileId: string;
}

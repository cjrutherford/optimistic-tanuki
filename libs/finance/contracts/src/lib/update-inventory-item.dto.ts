import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  Matches,
  IsString,
  IsNumber,
  IsBoolean,
  IsOptional,
} from 'class-validator';
import { FinanceWorkspace } from './finance-workspace.type';

export class UpdateInventoryItemDto {
  @ApiPropertyOptional({
    description: 'Currency code; legacy amounts are USD',
    default: 'USD',
  })
  @IsOptional()
  @Matches(/^[A-Z]{3}$/)
  currency?: string;

  @ApiPropertyOptional({
    description: 'The name of the inventory item',
    required: false,
  })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({
    description: 'Description of the inventory item',
    required: false,
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({
    description: 'The quantity of the inventory item',
    required: false,
  })
  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  quantity?: number;

  @ApiProperty({
    description: 'The unit value of the inventory item',
    required: false,
  })
  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  unitValue?: number;

  @ApiPropertyOptional({
    description: 'The category of the inventory item',
    required: false,
  })
  @IsString()
  @IsOptional()
  category?: string;

  @ApiPropertyOptional({
    description: 'Whether the inventory item is active',
    required: false,
  })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({
    description: 'SKU of the inventory item',
    required: false,
  })
  @IsString()
  @IsOptional()
  sku?: string;

  @ApiPropertyOptional({
    description: 'Location of the inventory item',
    required: false,
  })
  @IsString()
  @IsOptional()
  location?: string;

  @ApiPropertyOptional({
    description: 'Workspace for the inventory item',
    required: false,
  })
  @IsString()
  @IsOptional()
  workspace?: FinanceWorkspace;
}

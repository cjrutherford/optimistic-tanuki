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

export class UpdateBudgetDto {
  @ApiPropertyOptional({
    description: 'Currency code; legacy amounts are USD',
    default: 'USD',
  })
  @IsOptional()
  @Matches(/^[A-Z]{3}$/)
  currency?: string;

  @ApiPropertyOptional({
    description: 'The name of the budget',
    required: false,
  })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({
    description: 'The category of the budget',
    required: false,
  })
  @IsString()
  @IsOptional()
  category?: string;

  @ApiProperty({ description: 'The limit of the budget', required: false })
  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  limit?: number;

  @ApiProperty({
    description: 'The spent amount of the budget',
    required: false,
  })
  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  spent?: number;

  @ApiPropertyOptional({
    description: 'The period of the budget',
    required: false,
  })
  @IsString()
  @IsOptional()
  period?: string;

  @ApiPropertyOptional({
    description: 'Whether the budget is active',
    required: false,
  })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({
    description: 'Whether to alert on exceed',
    required: false,
  })
  @IsBoolean()
  @IsOptional()
  alertOnExceed?: boolean;

  @ApiPropertyOptional({
    description: 'Workspace for the budget',
    required: false,
  })
  @IsString()
  @IsOptional()
  workspace?: FinanceWorkspace;
}

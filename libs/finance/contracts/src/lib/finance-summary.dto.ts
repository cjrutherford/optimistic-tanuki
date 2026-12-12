import { ApiProperty } from '@nestjs/swagger';
import { FinanceWorkspace } from './finance-workspace.type';
import { FinanceCoachCardDto } from './finance-work-queue.dto';

export class FinanceCurrencyTotalsDto {
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Null denotes unresolved denomination; never converted',
  })
  currency: string | null;
  @ApiProperty() totalBalance: number;
  @ApiProperty() recordedSpending: number;
  @ApiProperty() assetValue: number;
  @ApiProperty() liabilityValue: number;
  @ApiProperty() netWorth: number;
}

export class FinanceSummaryMetricsDto {
  @ApiProperty()
  accountCount: number;

  @ApiProperty()
  budgetCount: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Null when multiple denominations prevent a combined total',
  })
  totalBalance: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Null when multiple denominations prevent a combined total',
  })
  monthlySpend: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Null when multiple denominations prevent a combined total',
  })
  assetValue: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Null when multiple denominations prevent a combined total',
  })
  liabilityValue: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Null when multiple denominations prevent a combined total',
  })
  netWorth: number | null;

  @ApiProperty()
  budgetsAtRiskCount: number;

  @ApiProperty()
  upcomingRecurringCount: number;
}

export class FinanceWorkspaceSummaryDto {
  @ApiProperty({ type: [FinanceCurrencyTotalsDto] })
  currencyTotals: FinanceCurrencyTotalsDto[];
  @ApiProperty()
  workspace: FinanceWorkspace;

  @ApiProperty()
  headline: string;

  @ApiProperty({ type: FinanceSummaryMetricsDto })
  metrics: FinanceSummaryMetricsDto;

  @ApiProperty({ type: [FinanceCoachCardDto] })
  coachCards: FinanceCoachCardDto[];
}

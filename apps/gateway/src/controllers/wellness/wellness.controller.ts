import {
  Controller,
  Get,
  Header,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Req,
  Inject,
  HttpException,
  HttpStatus,
  Logger,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AiOrchestrationReadinessInterceptor } from '../../interceptors/ai-orchestration-readiness.interceptor';
import { ClientProxy } from '@nestjs/microservices';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { firstValueFrom } from 'rxjs';
import {
  ServiceTokens,
  WellnessCommands,
  WellnessAiCommands,
} from '@optimistic-tanuki/constants';

import { LongRunning } from '../../decorators/request-timeout.decorator';
import { AuthGuard } from '../../auth/auth.guard';
import { Public } from '../../decorators/public.decorator';

type JournalRequest = { user?: { userId?: string; profileId?: string } };

type DailyFour = {
  affirmation: string;
  mindfulActivity: string;
  gratitude: string;
  plannedPleasurable: string;
  public?: boolean;
};
type DailySix = DailyFour & { judgement: string; nonJudgement: string };

@ApiTags('wellness')
@Controller('wellness')
export class WellnessController {
  private readonly logger = new Logger(WellnessController.name);

  constructor(
    @Inject(ServiceTokens.WELLNESS_SERVICE)
    private readonly wellnessClient: ClientProxy,
    @Inject(ServiceTokens.AI_ORCHESTRATION_SERVICE)
    private readonly aiOrchestrationClient: ClientProxy
  ) {
    this.wellnessClient.connect().catch((e) => console.error(e));
    this.aiOrchestrationClient.connect().catch((e) => console.error(e));
  }

  @Post('ai/prompt')
  @LongRunning()
  @UseInterceptors(AiOrchestrationReadinessInterceptor)
  @ApiOperation({ summary: 'Generate an AI wellness prompt' })
  @ApiResponse({ status: 200, description: 'AI prompt generated successfully' })
  async generateAiPrompt(
    @Body()
    data: {
      userInput: string;
      contextType: string;
      additionalContext?: string;
    }
  ) {
    try {
      this.logger.log(`Generating AI prompt for context: ${data.contextType}`);
      return await firstValueFrom(
        this.aiOrchestrationClient.send(
          { cmd: WellnessAiCommands.GENERATE_PROMPT },
          data
        )
      );
    } catch {
      this.logger.error('Error generating AI prompt:');
      throw new HttpException(
        'Failed to generate AI prompt',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Post('ai/context')
  @LongRunning()
  @UseInterceptors(AiOrchestrationReadinessInterceptor)
  @ApiOperation({ summary: 'Get wellness context description' })
  @ApiResponse({ status: 200, description: 'Context description returned' })
  async getWellnessContext(@Body() data: { contextType: string }) {
    try {
      return await firstValueFrom(
        this.aiOrchestrationClient.send(
          { cmd: WellnessAiCommands.GET_CONTEXT },
          data
        )
      );
    } catch {
      this.logger.error('Error getting wellness context:');
      throw new HttpException(
        'Failed to get wellness context',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Post('ai/affirmation')
  @LongRunning()
  @ApiOperation({ summary: 'Get AI affirmation suggestion' })
  @ApiResponse({ status: 200, description: 'Affirmation suggestion returned' })
  async getAffirmationSuggestion(@Body() data: { userGoals?: string[] }) {
    try {
      return await firstValueFrom(
        this.aiOrchestrationClient.send(
          { cmd: WellnessAiCommands.GET_AFFIRMATION },
          data
        )
      );
    } catch {
      this.logger.error('Error getting affirmation:');
      throw new HttpException(
        'Failed to get affirmation suggestion',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Post('ai/mindful-activity')
  @LongRunning()
  @ApiOperation({ summary: 'Get AI mindful activity suggestion' })
  @ApiResponse({ status: 200, description: 'Activity suggestion returned' })
  async getMindfulActivitySuggestion(
    @Body() data: { previousActivities?: string[] }
  ) {
    try {
      return await firstValueFrom(
        this.aiOrchestrationClient.send(
          { cmd: WellnessAiCommands.GET_MINDFUL_ACTIVITY },
          data
        )
      );
    } catch {
      this.logger.error('Error getting mindful activity:');
      throw new HttpException(
        'Failed to get mindful activity suggestion',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Post('ai/gratitude-analysis')
  @LongRunning()
  @ApiOperation({ summary: 'Get AI gratitude analysis' })
  @ApiResponse({ status: 200, description: 'Gratitude analysis returned' })
  async analyzeGratitude(@Body() data: { gratitudeEntry: string }) {
    try {
      return await firstValueFrom(
        this.aiOrchestrationClient.send(
          { cmd: WellnessAiCommands.ANALYZE_GRATITUDE },
          data
        )
      );
    } catch {
      this.logger.error('Error analyzing gratitude:');
      throw new HttpException(
        'Failed to analyze gratitude',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Post('ai/judgment-reflection')
  @LongRunning()
  @ApiOperation({ summary: 'Get AI judgment reflection' })
  @ApiResponse({ status: 200, description: 'Judgment reflection returned' })
  async reflectJudgment(@Body() data: { judgment: string }) {
    try {
      return await firstValueFrom(
        this.aiOrchestrationClient.send(
          { cmd: WellnessAiCommands.REFLECT_JUDGMENT },
          data
        )
      );
    } catch {
      this.logger.error('Error reflecting on judgment:');
      throw new HttpException(
        'Failed to generate judgment reflection',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  private profile(req: JournalRequest) {
    if (!req.user?.userId) {
      throw new HttpException(
        'Sign in to use your journal',
        HttpStatus.UNAUTHORIZED
      );
    }
    if (!req.user.profileId?.trim()) {
      throw new HttpException(
        'An active profile is required',
        HttpStatus.FORBIDDEN
      );
    }
    return req.user.profileId;
  }

  private async journal(
    cmd: WellnessCommands,
    payload: object,
    failure: string
  ) {
    try {
      return await firstValueFrom(this.wellnessClient.send({ cmd }, payload));
    } catch (error) {
      const message =
        typeof error === 'string'
          ? error
          : (error as { message?: string })?.message;
      if (message === 'Invalid journal entry') {
        throw new HttpException(message, HttpStatus.BAD_REQUEST);
      }
      if (
        typeof message === 'string' &&
        /^(Not authorized to (update|delete) this entry|Daily(Four|Six) entry not found)$/.test(
          message
        )
      ) {
        throw new HttpException(
          'Journal entry not found',
          HttpStatus.NOT_FOUND
        );
      }
      this.logger.error(failure);
      throw new HttpException(failure, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @UseGuards(AuthGuard)
  @Post('daily-four')
  @ApiOperation({ summary: 'Create a Daily Four entry' })
  async createDailyFour(@Body() dto: DailyFour, @Req() req: JournalRequest) {
    return this.journal(
      WellnessCommands.CREATE_DAILY_FOUR,
      { profileId: this.profile(req), dto },
      'Failed to create DailyFour entry'
    );
  }

  @Public()
  @UseGuards(AuthGuard)
  @Header('Cache-Control', 'private, no-store')
  @Get('daily-four')
  @ApiOperation({ summary: 'Get Daily Four entries' })
  async getDailyFour(
    @Req() req: JournalRequest,
    @Query('publicOnly') publicOnly?: string,
    @Query('public') legacyPublic?: string
  ) {
    const failure = 'Failed to fetch DailyFour entries';
    if (publicOnly === 'true' || legacyPublic === 'true') {
      return this.journal(
        WellnessCommands.GET_DAILY_FOUR_ALL,
        { publicOnly: true },
        failure
      );
    }
    return this.journal(
      WellnessCommands.GET_DAILY_FOUR_BY_PROFILE,
      { profileId: this.profile(req) },
      failure
    );
  }

  @UseGuards(AuthGuard)
  @Patch('daily-four/:id')
  @ApiOperation({ summary: 'Update a Daily Four entry' })
  async updateDailyFour(
    @Param('id') id: string,
    @Body() dto: Partial<DailyFour>,
    @Req() req: JournalRequest
  ) {
    return this.journal(
      WellnessCommands.UPDATE_DAILY_FOUR,
      { id, profileId: this.profile(req), dto },
      'Failed to update DailyFour entry'
    );
  }

  @UseGuards(AuthGuard)
  @Delete('daily-four/:id')
  @ApiOperation({ summary: 'Delete a Daily Four entry' })
  async deleteDailyFour(@Param('id') id: string, @Req() req: JournalRequest) {
    return this.journal(
      WellnessCommands.DELETE_DAILY_FOUR,
      { id, profileId: this.profile(req) },
      'Failed to delete DailyFour entry'
    );
  }

  @UseGuards(AuthGuard)
  @Post('daily-six')
  @ApiOperation({ summary: 'Create a Daily Six entry' })
  async createDailySix(@Body() dto: DailySix, @Req() req: JournalRequest) {
    return this.journal(
      WellnessCommands.CREATE_DAILY_SIX,
      { profileId: this.profile(req), dto },
      'Failed to create DailySix entry'
    );
  }

  @Public()
  @UseGuards(AuthGuard)
  @Header('Cache-Control', 'private, no-store')
  @Get('daily-six')
  @ApiOperation({ summary: 'Get Daily Six entries' })
  async getDailySix(
    @Req() req: JournalRequest,
    @Query('publicOnly') publicOnly?: string,
    @Query('public') legacyPublic?: string
  ) {
    const failure = 'Failed to fetch DailySix entries';
    if (publicOnly === 'true' || legacyPublic === 'true') {
      return this.journal(
        WellnessCommands.GET_DAILY_SIX_ALL,
        { publicOnly: true },
        failure
      );
    }
    return this.journal(
      WellnessCommands.GET_DAILY_SIX_BY_PROFILE,
      { profileId: this.profile(req) },
      failure
    );
  }

  @UseGuards(AuthGuard)
  @Patch('daily-six/:id')
  @ApiOperation({ summary: 'Update a Daily Six entry' })
  async updateDailySix(
    @Param('id') id: string,
    @Body() dto: Partial<DailySix>,
    @Req() req: JournalRequest
  ) {
    return this.journal(
      WellnessCommands.UPDATE_DAILY_SIX,
      { id, profileId: this.profile(req), dto },
      'Failed to update DailySix entry'
    );
  }

  @UseGuards(AuthGuard)
  @Delete('daily-six/:id')
  @ApiOperation({ summary: 'Delete a Daily Six entry' })
  async deleteDailySix(@Param('id') id: string, @Req() req: JournalRequest) {
    return this.journal(
      WellnessCommands.DELETE_DAILY_SIX,
      { id, profileId: this.profile(req) },
      'Failed to delete DailySix entry'
    );
  }
}

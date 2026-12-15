import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  CardComponent,
  ButtonComponent,
  ModalComponent,
} from '@optimistic-tanuki/common-ui';
import { StepperComponent } from '../stepper/stepper.component';
import { StepType } from '../stepper/stepper.types';
import {
  DailySixService,
  CreateDailySixDto,
} from '../../services/daily-six.service';
import { AiAssistanceService } from '../../services/ai-assistance.service';
import { MessageService } from '../../services/message.service';
import { JournalHistoryComponent } from '../shared/journal-history.component';
import { SpinnerComponent } from '@optimistic-tanuki/common-ui';
import { DAILY_STEPPER_SHARED_STYLES } from '../shared/daily-stepper.styles';

@Component({
  selector: 'app-daily-six',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ModalComponent,
    JournalHistoryComponent,
    CardComponent,
    ButtonComponent,
    StepperComponent,
    SpinnerComponent,
  ],
  template: `
    <div class="container">
      <h1 class="page-title">Daily Six</h1>

      <otui-card class="stepper-card">
        <app-stepper
          [questions]="steps()"
          (stepUpdate)="onStepUpdate($event)"
          (completed)="onStepperComplete($event)"
        >
        </app-stepper>
      </otui-card>

      @if(showCompletionModal()){
      <otui-modal
        [visible]="true"
        heading="Save your entry"
        [closable]="!saving()"
        (close)="showCompletionModal.set(false)"
      >
        <p>
          Sharing publishes every answer with your profile to anyone, including
          signed-out visitors.
        </p>
        <div class="modal-actions" modal-footer>
          <otui-button
            variant="primary"
            [disabled]="saving()"
            (action)="submitEntry(false)"
            >Save privately</otui-button
          >
          <otui-button
            variant="secondary"
            [disabled]="saving()"
            (action)="submitEntry(true)"
            >Share publicly</otui-button
          >
        </div>
      </otui-modal>
      }

      <!-- Loading Modal -->
      @if (isLoading()) {
      <div class="modal-overlay">
        <div class="modal-content loading-content">
          <h2>Analyzing your response...</h2>
          <p>
            The AI is reviewing your answer. Once complete, you'll have a chance
            to review and revise if needed.
          </p>
          <otui-spinner [styleType]="'circle'" class="loading-spinner">
          </otui-spinner>
        </div>
      </div>
      }

      <app-journal-history kind="six" [steps]="steps()" />
    </div>
  `,
  styles: [DAILY_STEPPER_SHARED_STYLES],
})
export class DailySixComponent {
  private readonly dailySixService = inject(DailySixService);
  private readonly aiService = inject(AiAssistanceService);
  private readonly messageService = inject(MessageService);

  private readonly router = inject(Router);

  steps = signal<StepType[]>([
    {
      name: 'affirmation',
      label: 'Affirmation',
      question: 'Provide a small affirmation for yourself.',
      description:
        'This can be anything positive about yourself, or something you find inspirational.',
      canContinue: false,
    },
    {
      name: 'judgement',
      label: 'Judgement',
      question: 'What is something you are judging yourself for today?',
      description:
        'This can be anything that you feel is holding you back or causing you stress. It can be a small or large judgement, but it should be something that you are aware of.',
      canContinue: false,
    },
    {
      name: 'nonJudgement',
      label: 'Non-Judgement',
      question: 'What is something you can let go of today?',
      description:
        'This can be anything that you feel is holding you back, but it is important to practice framing it in a non-judgemental way. Instead of assigning positive or negative value, try to see things for what they are.',
      canContinue: false,
    },
    {
      name: 'plannedPleasurable',
      label: 'Planned Pleasurable',
      question: 'What is something pleasurable you plan to do today?',
      description:
        'This can be a small activity that brings you joy, like reading a book or going for a walk.',
      canContinue: false,
    },
    {
      name: 'mindfulActivity',
      label: 'Mindful Activity',
      question: 'What is something you plan to do today that is mindful?',
      description:
        'This can be anything that helps you stay present and engaged, like meditation or deep breathing. It can be a mundane task or chore that you plan to do with all your presence.',
      canContinue: false,
    },
    {
      name: 'gratitude',
      label: 'Gratitude',
      question: 'What is something you are grateful for today?',
      description:
        'This can be anything that brings you joy or happiness, like a friend, family member, or pet.',
      canContinue: false,
    },
  ]);

  isLoading = signal(false);
  showCompletionModal = signal(false);
  saving = signal(false);
  private answers: string[] = [];

  onStepUpdate(step: StepType): void {
    const currentStepIndex = this.steps().findIndex(
      (s) => s.name === step.name
    );

    if (currentStepIndex !== -1 && step.answer?.trim()) {
      this.isLoading.set(true);
      this.analyzeStepResponse(step, currentStepIndex);
    }
  }

  private analyzeStepResponse(step: StepType, index: number): void {
    const analysisMap: { [key: string]: () => void } = {
      affirmation: () => {
        this.aiService.getAffirmation().subscribe({
          next: (response) => {
            this.updateStepResponse(index, response.suggestion, true);
          },
          error: () => this.handleAnalysisError(index),
        });
      },
      judgement: () => {
        this.aiService.reflectJudgment(step.answer || '').subscribe({
          next: (response) => {
            this.updateStepResponse(index, response.reflection, true);
          },
          error: () => this.handleAnalysisError(index),
        });
      },
      nonJudgement: () => {
        // Provide supportive feedback for non-judgement practice
        this.updateStepResponse(
          index,
          "Practicing non-judgement is a powerful skill. You're learning to observe without assigning value - this is great progress!",
          true
        );
      },
      mindfulActivity: () => {
        this.aiService.getMindfulActivitySuggestion().subscribe({
          next: (response) => {
            this.updateStepResponse(
              index,
              `Suggestion: ${response.suggestion}`,
              true
            );
          },
          error: () => this.handleAnalysisError(index),
        });
      },
      gratitude: () => {
        this.aiService.analyzeGratitudeEntry(step.answer || '').subscribe({
          next: (response) => {
            this.updateStepResponse(index, response.analysis, true);
          },
          error: () => this.handleAnalysisError(index),
        });
      },
      plannedPleasurable: () => {
        this.updateStepResponse(
          index,
          'This looks like a great plan! Remember to be fully present when you do this activity.',
          true
        );
      },
    };

    const analyze = analysisMap[step.name];
    if (analyze) {
      analyze();
    } else {
      this.isLoading.set(false);
    }
  }

  private updateStepResponse(
    index: number,
    response: string,
    canContinue: boolean
  ): void {
    const updatedSteps = [...this.steps()];
    updatedSteps[index] = {
      ...updatedSteps[index],
      response,
      canContinue,
    };
    this.steps.set(updatedSteps);
    this.isLoading.set(false);
  }

  private handleAnalysisError(index: number): void {
    const updatedSteps = [...this.steps()];
    updatedSteps[index] = {
      ...updatedSteps[index],
      response: 'Unable to analyze response. You can continue with your entry.',
      canContinue: true,
    };
    this.steps.set(updatedSteps);
    this.isLoading.set(false);
    this.messageService.error('AI analysis failed. You can still continue.');
  }

  onStepperComplete(answers: string[]): void {
    this.answers = answers;
    this.showCompletionModal.set(true);
  }

  submitEntry(isPublic: boolean): void {
    if (this.saving()) return;
    this.saving.set(true);
    const [
      affirmation,
      judgement,
      nonJudgement,
      plannedPleasurable,
      mindfulActivity,
      gratitude,
    ] = this.answers;

    const dto: CreateDailySixDto = {
      affirmation,
      judgement,
      nonJudgement,
      plannedPleasurable,
      mindfulActivity,
      gratitude,
      public: isPublic,
    };

    this.dailySixService.create(dto).subscribe({
      next: () => {
        this.messageService.success('Daily Six entry saved successfully!');
        this.showCompletionModal.set(false);
        this.resetForm();

        this.router.navigate(['/dashboard']);
      },
      error: () => {
        this.saving.set(false);
        this.messageService.error('Failed to save entry. Please try again.');
        this.showCompletionModal.set(false);
      },
    });
  }

  private resetForm(): void {
    this.answers = [];
    this.steps.set(
      this.steps().map((step) => ({
        ...step,
        response: undefined,
        canContinue: false,
        answer: undefined,
      }))
    );
  }
}

import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import {
  CardComponent,
  ButtonComponent,
  BadgeComponent,
} from '@optimistic-tanuki/common-ui';
import { JobDispatchStatus, JobRecord } from '../../models/field-flow.models';
import { FieldFlowApiService } from '../../services/field-flow-api.service';

@Component({
  selector: 'flow-status',
  standalone: true,
  imports: [CommonModule, CardComponent, ButtonComponent, BadgeComponent],
  templateUrl: './status.component.html',
  styleUrl: './status.component.scss',
})
export class StatusComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  readonly apiService = inject(FieldFlowApiService);

  jobId = '';
  job: JobRecord | null = null;
  isLoading = false;
  loadError = '';

  readonly statusSteps: {
    key: JobDispatchStatus;
    label: string;
    description: string;
  }[] = [
    {
      key: 'scheduled',
      label: 'Scheduled',
      description: 'Your selected arrival window has been recorded.',
    },
    {
      key: 'en_route',
      label: 'En Route',
      description:
        'Technician van is dispatched and traveling to your location.',
    },
    {
      key: 'in_progress',
      label: 'Work in Progress',
      description:
        'On-site execution underway per confirmed package specifications.',
    },
    {
      key: 'completed',
      label: 'Completed',
      description: 'The team marked this service complete.',
    },
  ];

  ngOnInit(): void {
    this.jobId = this.route.snapshot.paramMap.get('id') || '';
    this.loadJob();
  }

  loadJob(): void {
    this.job = null;
    this.loadError = '';
    this.isLoading = true;

    if (!this.jobId) {
      this.isLoading = false;
      return;
    }

    this.apiService.getJobStatus(this.jobId).subscribe({
      next: (jobData) => {
        this.job = jobData;
        this.isLoading = false;
      },
      error: () => {
        this.job = null;
        this.loadError = 'Unable to load job status. Please try again.';
        this.isLoading = false;
      },
    });
  }

  isStepActive(step: JobDispatchStatus): boolean {
    if (!this.job) return false;
    const order: JobDispatchStatus[] = [
      'scheduled',
      'en_route',
      'in_progress',
      'completed',
    ];
    const currentIndex = order.indexOf(this.job.status);
    const stepIndex = order.indexOf(step);
    return stepIndex <= currentIndex;
  }
}

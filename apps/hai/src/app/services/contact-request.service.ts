import { FormControl, Validators } from '@angular/forms';
import { Injectable, inject, signal } from '@angular/core';
import { OptomisitcTanukiAPIService } from '@optimistic-tanuki/blogging-data-access';
import { AnalyticsService } from './analytics.service';

import {
  IntakeAttempt,
  hasLead,
  type IntakeReceipt,
} from '@optimistic-tanuki/blogging-data-access';
export interface ContactRequest {
  name: string;
  email: string;
  subject: string;
  message: string;
}

export const CONTACT_RECEIVED_MESSAGE =
  'Message received. We aim to reply personally within one business hour, Monday–Friday, 9 a.m.–5 p.m. Eastern.';

export const CONTACT_FAILED_MESSAGE =
  'Unable to submit the message right now. Please try again shortly.';

/**
 * Sends contact-form submissions and carries a prefilled message between
 * pages, e.g. from the cost comparison to the contact page.
 */
@Injectable({ providedIn: 'root' })
export class ContactRequestService {
  private readonly attempt = new IntakeAttempt();
  private readonly blogging = inject(OptomisitcTanukiAPIService);
  private readonly analytics = inject(AnalyticsService);

  readonly submitting = signal(false);
  readonly status = signal<string | null>(null);
  readonly prefill = signal<string | null>(null);

  setPrefill(message: string): void {
    this.prefill.set(message);
    this.status.set(null);
  }

  submit(request: ContactRequest, sourcePage: string): void {
    if (this.submitting()) return;
    const name = request.name.trim(),
      email = request.email.trim(),
      message = request.message.trim();
    if (name.length < 2 || name.length > 100) {
      this.status.set('Enter a name between 2 and 100 characters.');
      return;
    }
    if (
      !email ||
      email.length > 255 ||
      Validators.email(new FormControl(email))
    ) {
      this.status.set('Enter a valid email address so we can reply.');
      return;
    }
    if (message.length < 10 || message.length > 5000) {
      this.status.set('Enter a message between 10 and 5,000 characters.');
      return;
    }
    this.submitting.set(true);
    this.status.set(null);

    this.blogging
      .contactControllerCreateContact<IntakeReceipt>(
        {
          ...request,
          name,
          email,
          message,
          appScope: 'hai',
          sourcePage: `${sourcePage}${this.analytics.campaignQuery()}`,
          sourceLabel: 'HAI',
        },
        this.attempt.options()
      )
      .subscribe({
        next: (receipt) => {
          if (hasLead(receipt)) this.attempt.complete();
          this.submitting.set(false);
          this.status.set(
            hasLead(receipt) ? CONTACT_RECEIVED_MESSAGE : CONTACT_FAILED_MESSAGE
          );
        },
        error: () => {
          this.submitting.set(false);
          this.status.set(CONTACT_FAILED_MESSAGE);
        },
      });
  }
}

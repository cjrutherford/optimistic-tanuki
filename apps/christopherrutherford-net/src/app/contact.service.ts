import { Injectable, inject } from '@angular/core';
import { tap } from 'rxjs';
import {
  IntakeAttempt,
  hasLead,
  type IntakeReceipt,
  OptomisitcTanukiAPIService,
} from '@optimistic-tanuki/blogging-data-access';

@Injectable({
  providedIn: 'root',
})
export class ContactService {
  private readonly blogging = inject(OptomisitcTanukiAPIService);

  private readonly attempt = new IntakeAttempt();

  postContact(data: {
    name: string;
    email: string;
    message: string;
    subject: string;
  }) {
    const subject = data.subject?.trim() || 'General Inquiry';
    return this.blogging
      .contactControllerCreateContact<IntakeReceipt>(
        {
          ...data,
          subject: `[Christopher Rutherford net] ${subject}`,
          appScope: 'christopherrutherford-net',
          sourcePage: '/#contact',
          sourceLabel: 'Christopher Rutherford Net',
        },
        this.attempt.options()
      )
      .pipe(
        tap((receipt) => {
          if (hasLead(receipt)) this.attempt.complete();
        })
      );
  }
}

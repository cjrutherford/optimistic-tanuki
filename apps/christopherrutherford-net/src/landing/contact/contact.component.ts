import { Component, inject, signal } from '@angular/core';

import { FormControl, Validators } from '@angular/forms';
import { hasLead } from '@optimistic-tanuki/blogging-data-access';
import { ContactFormComponent } from '@optimistic-tanuki/blogging-ui';
import { SectionHeadingComponent } from '@optimistic-tanuki/common-ui';
import { ContactService } from '../../app/contact.service';
import { PROFILE } from '../profile.data';

export type ContactStatus = 'idle' | 'pending' | 'success' | 'error';

@Component({
  selector: 'app-contact',
  providers: [ContactService],
  imports: [ContactFormComponent, SectionHeadingComponent],
  templateUrl: './contact.component.html',
  styleUrl: './contact.component.scss',
})
export class ContactComponent {
  readonly profile = PROFILE;

  private contactService = inject(ContactService);

  readonly status = signal<ContactStatus>('idle');

  readonly validation = signal('');
  subjects = [
    'Employment opportunity',
    'Contract engineering',
    'Consulting project',
    'Collaboration / open source',
    'General inquiry',
  ].map((label) => ({ value: label, label }));

  onContactFormSubmit($event: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }) {
    if (this.status() === 'pending') {
      return;
    }
    const name = $event.name.trim();
    const email = $event.email.trim();
    const message = $event.message.trim();
    this.validation.set(
      name.length < 2 || name.length > 100
        ? 'Enter a name between 2 and 100 characters.'
        : !email ||
          email.length > 255 ||
          Validators.email(new FormControl(email))
        ? 'Enter a valid email address so I can reply.'
        : message.length < 10 || message.length > 5000
        ? 'Enter a message between 10 and 5,000 characters.'
        : ''
    );
    if (this.validation()) {
      this.status.set('idle');
      return;
    }
    this.status.set('pending');
    this.contactService
      .postContact({ ...$event, name, email, message })
      .subscribe({
        next: (receipt) =>
          this.status.set(hasLead(receipt) ? 'success' : 'error'),
        error: () => {
          // Deliberately generic: never log the payload or error body (PII).
          console.error('Contact form submission failed');
          this.status.set('error');
        },
      });
  }
}

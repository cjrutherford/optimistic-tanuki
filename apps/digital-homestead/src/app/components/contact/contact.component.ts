import { Component, inject, signal } from '@angular/core';

import { FormControl, Validators } from '@angular/forms';
import { hasLead } from '@optimistic-tanuki/blogging-data-access';
import { ContactFormComponent } from '@optimistic-tanuki/blogging-ui';
import { HeadingComponent } from '@optimistic-tanuki/common-ui';
import { ContactService } from '../../contact.service';

export type ContactStatus = 'idle' | 'pending' | 'success' | 'error';

@Component({
  selector: 'dh-contact',

  imports: [ContactFormComponent, HeadingComponent],
  templateUrl: './contact.component.html',
  styleUrl: './contact.component.scss',
})
export class ContactComponent {
  private contactService = inject(ContactService);

  readonly status = signal<ContactStatus>('idle');

  readonly validation = signal('');

  subjects = [
    { value: 'general', label: 'General Inquiry' },
    { value: 'support', label: 'Support' },
    { value: 'feedback', label: 'Feedback' },
    { value: 'other', label: 'Other' },
  ];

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

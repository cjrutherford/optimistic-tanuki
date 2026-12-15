import { DOCUMENT } from '@angular/common';
import { Component, inject } from '@angular/core';
import {
  CardComponent,
  SectionHeadingComponent,
} from '@optimistic-tanuki/common-ui';
import { AppBarComponent } from '@optimistic-tanuki/navigation-ui';
import { PersonalityBackdropComponent } from '@optimistic-tanuki/theme-ui';

@Component({
  selector: 'app-root',
  imports: [
    AppBarComponent,
    PersonalityBackdropComponent,
    CardComponent,
    SectionHeadingComponent,
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent {
  private readonly document = inject(DOCUMENT);
  protected readonly download = `curl --fail --silent --show-error \\\n  "${this.document.location?.origin}/api-docs-json" \\\n  --output tanuki-api.json`;
  protected readonly inspect = `node <<'NODE'
const api = require('./tanuki-api.json');
const route = api.paths['/api/billing/usage/batch'];
const event = api.components.schemas.RecordUsageDto;
console.log(route.post.summary);
console.log(event.required.join(', '));
NODE`;
  protected readonly example = JSON.stringify(
    {
      events: [
        {
          tenantId: 'demo-tenant',
          appScope: 'demo-app',
          meterId: 'api-requests',
          eventKey: 'demo-request-001',
          quantity: 1,
        },
      ],
    },
    null,
    2
  );

  protected onMenuToggle(): void {
    this.document
      .getElementById('quickstart')
      ?.scrollIntoView({ block: 'start' });
  }
}

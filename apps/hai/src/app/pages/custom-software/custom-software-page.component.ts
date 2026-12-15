import { Component } from '@angular/core';
import { CtaPanelComponent } from '../../components/shared/cta-panel.component';
import { ServicesSectionComponent } from '../../components/landing/services-section.component';
import { SERVICE_PILLARS, SERVICE_PROOF } from '../../content/site-content';
import { RelatedLinksComponent } from '../../components/shared/related-links.component';
import {
  CUSTOM_SOFTWARE_RELATED_PROMPT,
  LEARN_AND_SUPPORT_LINKS,
} from '../../content/related-links';

@Component({
  selector: 'hai-custom-software-page',
  standalone: true,
  imports: [CtaPanelComponent, ServicesSectionComponent, RelatedLinksComponent],
  template: `
    <h1 class="visually-hidden">Custom software</h1>
    <hai-services-section
      [serviceProof]="serviceProof"
      [servicePillars]="servicePillars"
    ></hai-services-section>
    <hai-cta-panel
      title="Which task do you keep repeating?"
      text="For example, you might copy each order from an email into a spreadsheet. Tell us where the information starts, who needs it and what should happen next. Leave out customer details."
      [action]="{
        label: 'Ask about automating a task',
        route: '/contact',
        queryParams: { subject: 'custom-portal' }
      }"
    ></hai-cta-panel>
    <hai-related-links
      [prompt]="relatedPrompt"
      [links]="relatedLinks"
    ></hai-related-links>
  `,
})
export class CustomSoftwarePageComponent {
  readonly servicePillars = SERVICE_PILLARS;
  readonly serviceProof = SERVICE_PROOF;
  readonly relatedPrompt = CUSTOM_SOFTWARE_RELATED_PROMPT;
  readonly relatedLinks = LEARN_AND_SUPPORT_LINKS;
}

import { Component } from '@angular/core';

import { SectionHeadingComponent } from '@optimistic-tanuki/common-ui';
import { PROFILE } from '../profile.data';

@Component({
  selector: 'app-services-grid',
  imports: [SectionHeadingComponent],
  templateUrl: './services-grid.component.html',
  styleUrl: './services-grid.component.scss',
})
export class ServicesGridComponent {
  readonly profile = PROFILE;
}

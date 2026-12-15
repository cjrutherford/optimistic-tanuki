import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { CardComponent, BadgeComponent } from '@optimistic-tanuki/common-ui';

import { FieldFlowApiService } from '../../services/field-flow-api.service';

@Component({
  selector: 'flow-deposit',
  standalone: true,
  imports: [CommonModule, RouterModule, CardComponent, BadgeComponent],
  templateUrl: './deposit.component.html',
  styleUrl: './deposit.component.scss',
})
export class DepositComponent {
  readonly apiService = inject(FieldFlowApiService);
}

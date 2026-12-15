import {
  ButtonComponent,
  CardComponent,
  StateMessageComponent,
  BadgeComponent,
} from '@optimistic-tanuki/common-ui';
import {
  TextInputComponent,
  TextAreaComponent,
} from '@optimistic-tanuki/form-ui';
import {
  ViewChildren,
  QueryList,
  Component,
  OnInit,
  Inject,
  PLATFORM_ID,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { ChangeOrderResponseDto } from '@optimistic-tanuki/models';
import { SignatureCanvasComponent } from '@optimistic-tanuki/canvas-ui';
import { ProjectNexusApiService } from '../../services/project-nexus-api.service';

@Component({
  selector: 'nexus-change-orders-page',
  standalone: true,
  imports: [
    ButtonComponent,
    CardComponent,
    StateMessageComponent,
    BadgeComponent,
    TextInputComponent,
    TextAreaComponent,
    CommonModule,
    FormsModule,
    RouterModule,
    SignatureCanvasComponent,
  ],
  template: `
    <div class="page-container">
      <p class="eyebrow">Digital approvals</p>
      <h1 class="page-title">Change orders</h1>

      <otui-state-message *ngIf="loadError" [headline]="loadError" />

      <div class="orders-list">
        <otui-card *ngFor="let order of changeOrders" class="order-card">
          <div class="order-header">
            <strong class="order-title">{{ order.title }}</strong>
            <otui-badge>
              {{ order.status }}
            </otui-badge>
          </div>
          <p class="order-desc">{{ order.description }}</p>
          <p class="order-amount">{{ formatAmount(order.amountCents) }}</p>
          <ul class="signature-list">
            <li *ngFor="let signature of order.signatures">
              {{ signature.role }}: {{ signature.name }}
            </li>
          </ul>
          <div class="order-actions">
            <otui-button
              *ngIf="order.canApprove && order.status === 'submitted'"
              type="button"
              (action)="transition(order, 'approved')"
            >
              Approve
            </otui-button>
            <otui-button
              *ngIf="order.canApprove && order.status === 'submitted'"
              type="button"
              (action)="transition(order, 'rejected')"
            >
              Reject
            </otui-button>
            <otui-button
              *ngIf="order.canApprove && order.status === 'approved'"
              type="button"
              (action)="transition(order, 'applied')"
            >
              Mark applied
            </otui-button>
            <otui-button
              *ngIf="order.hasDocument"
              type="button"
              (action)="downloadDocument(order)"
            >
              Signed PDF
            </otui-button>
          </div>
        </otui-card>
      </div>

      <otui-state-message
        *ngIf="!loading && changeOrders.length === 0 && !loadError"
        headline="No change orders are filed for this project yet."
      />

      <otui-card class="submit-card">
        <h2 class="card-title">Submit a change order</h2>
        <lib-text-input
          label="Title"
          [(ngModel)]="form.title"
          (ngModelChange)="invalidate()"
        />
        <lib-text-area
          label="Description"
          [(ngModel)]="form.description"
          (ngModelChange)="invalidate()"
        />
        <lib-text-input
          label="Amount (USD)"
          [(ngModel)]="form.amount"
          (ngModelChange)="invalidate()"
        />
        <lib-text-input
          label="Owner name"
          [(ngModel)]="form.ownerName"
          (ngModelChange)="invalidate()"
        />
        <lib-text-input
          label="Contractor name"
          [(ngModel)]="form.contractorName"
          (ngModelChange)="invalidate()"
        />
        <p>
          Both parties sign the terms above. Editing any field clears both
          signatures.
        </p>
        <h3>Owner signature</h3>
        <nxui-signature-canvas
          ariaLabel="Owner signature pad"
          (signedChange)="ownerSignature = $event"
        ></nxui-signature-canvas>
        <h3>Contractor signature</h3>
        <nxui-signature-canvas
          ariaLabel="Contractor signature pad"
          (signedChange)="contractorSignature = $event"
        ></nxui-signature-canvas>
        <otui-state-message *ngIf="submitError" [headline]="submitError" />
        <otui-button
          type="button"
          [disabled]="!!loadError || !canSubmit() || isSubmitting"
          (action)="submit()"
        >
          <span *ngIf="!isSubmitting">Submit for approval</span>
          <span *ngIf="isSubmitting">Submitting...</span>
        </otui-button>
      </otui-card>
    </div>
  `,
  styles: [
    `
      .page-container {
        max-width: 900px;
        margin: 40px auto;
        padding: 0 24px;
      }
      .eyebrow {
        text-transform: uppercase;
        letter-spacing: 0.08em;
        font-size: 0.75rem;
        color: var(--accent);
        margin: 0 0 8px 0;
      }
      .page-title {
        font-size: 2rem;
        font-weight: 800;
        color: var(--foreground);
        margin: 0 0 24px 0;
      }
      .orders-list {
        display: flex;
        flex-direction: column;
        gap: 14px;
        margin-bottom: 32px;
      }
      .order-card {
        display: block;
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .order-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        margin-bottom: 8px;
      }
      .order-title {
        color: var(--foreground);
        font-size: 1.05rem;
      }
      .status-approved,
      .order-desc {
        color: var(--foreground-muted);
        font-size: 0.9rem;
        margin: 0 0 6px 0;
      }
      .order-amount {
        color: var(--accent);
        font-weight: 700;
        margin: 0 0 8px 0;
      }
      .signature-list {
        margin: 0 0 12px 0;
        padding-left: 18px;
        font-size: 0.85rem;
        color: var(--foreground-secondary);
      }
      .order-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .submit-card {
        display: block;
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .card-title {
        margin: 0 0 16px 0;
        color: var(--foreground);
      }
      nxui-signature-canvas {
        display: block;
        margin-bottom: 6px;
      }
    `,
  ],
})
export class ChangeOrdersPageComponent implements OnInit {
  projectId = '';
  changeOrders: ChangeOrderResponseDto[] = [];
  loading = true;
  loadError = '';

  isSubmitting = false;
  submitError = '';
  ownerSignature: string | null = null;
  contractorSignature: string | null = null;
  form = {
    title: '',
    description: '',
    amount: '',
    ownerName: '',
    contractorName: '',
  };

  constructor(
    private readonly route: ActivatedRoute,
    private readonly api: ProjectNexusApiService,

    @Inject(PLATFORM_ID) private readonly platformId: object
  ) {}

  ngOnInit(): void {
    this.projectId = this.route.snapshot.paramMap.get('id')?.trim() ?? '';
    if (!this.projectId) {
      this.loading = false;
      this.loadError = 'A project ID is required.';
      return;
    }
    void this.load();
  }

  formatAmount(amountCents: number): string {
    const sign = amountCents < 0 ? '-' : '';
    return `${sign}$${(Math.abs(amountCents) / 100).toFixed(2)}`;
  }

  @ViewChildren(SignatureCanvasComponent)
  pads!: QueryList<SignatureCanvasComponent>;
  invalidate() {
    this.pads?.forEach((pad) => pad.clear());
    this.ownerSignature = null;
    this.contractorSignature = null;
  }
  canSubmit(): boolean {
    return (
      this.form.title.trim().length >= 3 &&
      this.form.description.trim().length >= 10 &&
      /^-?\d{1,8}(\.\d{1,2})?$/.test(this.form.amount) &&
      this.form.ownerName.trim().length > 0 &&
      this.form.contractorName.trim().length > 0 &&
      !!this.ownerSignature &&
      !!this.contractorSignature
    );
  }

  submit(): void {
    if (!this.canSubmit() || this.isSubmitting) {
      return;
    }
    this.submitError = '';
    this.isSubmitting = true;
    const now = new Date().toISOString();
    this.api
      .submitChangeOrder(this.projectId, {
        projectId: this.projectId,
        title: this.form.title.trim(),
        description: this.form.description.trim(),
        amountCents: Math.round(Number(this.form.amount) * 100),
        signatures: [
          {
            name: this.form.ownerName.trim(),
            role: 'owner',
            signaturePng: this.ownerSignature as string,
            signedAt: now,
          },
          {
            name: this.form.contractorName.trim(),
            role: 'contractor',
            signaturePng: this.contractorSignature as string,
            signedAt: now,
          },
        ],
      })
      .subscribe({
        next: () => {
          this.isSubmitting = false;
          this.form = {
            title: '',
            description: '',
            amount: '',
            ownerName: '',
            contractorName: '',
          };
          this.invalidate();
          this.contractorSignature = null;
          void this.load();
        },
        error: (error: unknown) => {
          this.isSubmitting = false;
          this.submitError =
            error instanceof Error && error.message
              ? `Submission failed: ${error.message}`
              : 'Submission failed. Nothing was filed.';
        },
      });
  }

  transition(order: ChangeOrderResponseDto, transition: string): void {
    this.api
      .transitionChangeOrder(this.projectId, order.id, transition)
      .subscribe({
        next: () => void this.load(),
        error: () => {
          this.loadError = `Could not move the order to ${transition}.`;
        },
      });
  }

  downloadDocument(order: ChangeOrderResponseDto): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    this.api.downloadChangeOrderDocument(this.projectId, order.id).subscribe({
      next: (blob) => {
        if (!blob || blob.size === 0) {
          this.loadError = 'The signed document is unavailable.';
          return;
        }
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `change-order-${order.id}.pdf`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
      },
      error: () => {
        this.loadError = 'The signed document is unavailable.';
      },
    });
  }

  private load() {
    this.api.getChangeOrders(this.projectId).subscribe({
      next: (orders) => {
        this.loading = false;
        this.loadError = '';

        this.changeOrders = orders;
      },
      error: () => {
        this.loading = false;
        if (this.changeOrders.length === 0) {
          this.loadError =
            'Change orders are unavailable. Nothing is displayed.';
        } else {
          this.changeOrders = [];
          this.loadError = 'Access or connection lost. Reload to continue.';
        }
      },
    });
  }
}

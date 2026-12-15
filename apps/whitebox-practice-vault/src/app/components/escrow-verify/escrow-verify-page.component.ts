import { Component, OnInit, HostListener, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TotpChallengeModalComponent } from '@optimistic-tanuki/common-ui';
import { PracticeVaultApiService } from '../../services/practice-vault-api.service';
import { WireInstructionResponseDto } from '@optimistic-tanuki/models';

@Component({
  selector: 'vault-escrow-verify-page',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    FormsModule,
    TotpChallengeModalComponent,
  ],
  template: `
    <div class="escrow-page-container">
      <div class="page-header">
        <h1 class="page-title">Escrow wire verification</h1>
        <p class="page-lead">
          Sign in with the account named by your closing team. Enter the
          six-digit code from your enrolled authenticator. Details lock after
          one minute or when you leave the tab.
        </p>
      </div>

      <!-- Locked State Card -->
      <div *ngIf="!wireDetails" class="wire-locked-card">
        <div class="lock-graphic">
          <div class="lock-icon">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="48"
              height="48"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#38bdf8"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>
          <h2 class="locked-title">Wire instructions encrypted</h2>
          <p class="locked-desc">
            Your invitation works only with the intended account.
          </p>
        </div>
        <div class="verification-banner">
          Open your authenticator and enter the current six-digit code (TOTP).
        </div>
        <div
          class="callback-banner"
          role="note"
          aria-label="Verbal verification instruction"
        >
          <strong class="callback-title">CALL BEFORE YOU WIRE</strong>
          <p class="callback-text">
            Never send funds based on emailed wire instructions alone. After the
            details are revealed, verbally confirm every routing and account
            number with your settlement officer at a phone number you already
            trust, before authorizing any transfer. Do not call a number printed
            in these instructions.
          </p>
        </div>

        <div class="manual-input-section">
          <label class="input-label" for="otpInput"
            >Enter 6-digit rolling code</label
          >
          <div class="input-row">
            <input
              id="otpInput"
              type="text"
              class="otp-input"
              maxlength="6"
              inputmode="numeric"
              placeholder="Enter code from your authenticator"
              [(ngModel)]="manualOtp"
              [disabled]="!token || isValidating"
            />
            <button
              type="button"
              class="btn-decrypt"
              [disabled]="!token || manualOtp.length !== 6 || isValidating"
              (click)="submitOtp(manualOtp)"
            >
              <span *ngIf="!isValidating">Decrypt wire details</span>
              <span *ngIf="isValidating">Validating...</span>
            </button>
            <button
              type="button"
              class="btn-open-modal"
              [disabled]="!token || isValidating"
              (click)="isModalOpen = true"
            >
              Launch TOTP modal
            </button>
          </div>
        </div>

        <div *ngIf="errorMessage" class="error-banner" role="alert">
          {{ errorMessage }}
        </div>
      </div>

      <!-- Decrypted Instructions Card -->
      <div *ngIf="wireDetails" class="wire-revealed-card">
        <div class="revealed-header">
          <div class="unlocked-icon">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#22c55e"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 9.9-1" />
            </svg>
          </div>
          <div>
            <h2 class="revealed-title">Verified escrow wire instructions</h2>
            <p class="revealed-subtitle">
              Confirm the details by phone before sending money.
            </p>
          </div>
        </div>

        <div class="wire-grid">
          <div class="wire-item">
            <span class="wire-label">Beneficiary name</span>
            <span class="wire-value beneficiary-val">{{
              wireDetails.beneficiary
            }}</span>
          </div>
          <div class="wire-item">
            <span class="wire-label">Bank name</span>
            <span class="wire-value">{{ wireDetails.bankName }}</span>
          </div>
          <div class="wire-item">
            <span class="wire-label">Routing number (ABA)</span>
            <span class="wire-value code-val">{{
              wireDetails.routingNumber
            }}</span>
          </div>
          <div class="wire-item">
            <span class="wire-label">Account number</span>
            <span class="wire-value code-val">{{
              wireDetails.accountNumber
            }}</span>
          </div>
          <div class="wire-item">
            <span class="wire-label">Escrow reference code</span>
            <span class="wire-value code-val">{{ wireDetails.reference }}</span>
          </div>
          <div class="wire-item">
            <span class="wire-label">Verified timestamp</span>
            <span class="wire-value">{{
              wireDetails.verifiedAt | date : 'medium'
            }}</span>
          </div>
        </div>

        <div class="revealed-footer">
          <span class="compliance-note">{{
            wireDetails.complianceNotice
          }}</span>
          <button type="button" class="btn-lock-again" (click)="lockWire()">
            Re-encrypt instructions
          </button>
        </div>
      </div>
    </div>

    <!-- Reusable TOTP Challenge Modal -->
    <otui-totp-challenge-modal
      [isOpen]="isModalOpen"
      title="Escrow Wire Shield Verification"
      [beneficiary]="wireDetails?.beneficiary ?? ''"
      [escrowReference]="wireDetails?.reference ?? 'Pending verification'"
      [validating]="isValidating"
      [errorMessage]="errorMessage"
      (otpSubmitted)="submitOtp($event)"
      (modalClosed)="isModalOpen = false"
    ></otui-totp-challenge-modal>
  `,
  styles: [
    `
      .escrow-page-container {
        max-width: 900px;
        margin: 40px auto;
        padding: 0 24px;
      }
      .page-header {
        margin-bottom: 32px;
      }
      .page-title {
        font-size: 2rem;
        font-weight: 800;
        color: var(--foreground);
        margin: 0 0 10px 0;
        letter-spacing: -0.02em;
      }
      .page-lead {
        font-size: 1rem;
        line-height: 1.6;
        color: var(--foreground-muted);
        margin: 0 0 16px 0;
      }
      .statutory-callout {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .shield-badge {
        background: rgba(56, 189, 248, 0.12);
        border: 1px solid rgba(56, 189, 248, 0.35);
        color: var(--vault-accent-soft);
        font-size: 0.75rem;
        font-weight: 600;
        padding: 3px 10px;
        border-radius: 4px;
      }
      .wire-locked-card {
        background: var(--vault-background-deep);
        border: 1px solid rgba(56, 189, 248, 0.25);
        border-radius: 12px;
        padding: 40px 32px;
        text-align: center;
        box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.6);
      }
      .lock-graphic {
        max-width: 540px;
        margin: 0 auto 32px auto;
      }
      .lock-icon {
        background: rgba(56, 189, 248, 0.1);
        width: 80px;
        height: 80px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 0 auto 20px auto;
        border: 1px solid rgba(56, 189, 248, 0.3);
      }
      .locked-title {
        font-size: 1.4rem;
        font-weight: 700;
        color: var(--foreground);
        margin: 0 0 12px 0;
      }
      .locked-desc {
        font-size: 0.95rem;
        color: var(--foreground-muted);
        line-height: 1.6;
        margin: 0;
      }
      .token-highlight {
        color: var(--accent);
        font-family: monospace;
      }
      .manual-input-section {
        max-width: 480px;
        margin: 0 auto;
        text-align: left;
        background: rgba(15, 23, 42, 0.8);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 8px;
        padding: 20px;
      }
      .input-label {
        display: block;
        font-size: 0.8rem;
        font-weight: 600;
        text-transform: uppercase;
        color: var(--foreground-muted);
        margin-bottom: 8px;
      }
      .input-row {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
      }
      .otp-input {
        flex: 1;
        min-width: 140px;
        background: var(--vault-background-deepest);
        border: 1px solid rgba(56, 189, 248, 0.3);
        border-radius: 6px;
        padding: 10px 14px;
        color: var(--accent);
        font-size: 1.25rem;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-align: center;
        outline: none;
      }
      .otp-input:focus {
        border-color: var(--accent);
        box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.25);
      }
      .btn-decrypt {
        background: var(--vault-action-blue);
        color: var(--primary-foreground);
        border: none;
        padding: 10px 18px;
        border-radius: 6px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.15s ease;
      }
      .btn-decrypt:hover:not(:disabled) {
        background: var(--vault-action-blue-hover);
      }
      .btn-decrypt:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .btn-open-modal {
        background: rgba(255, 255, 255, 0.08);
        color: var(--foreground-secondary);
        border: 1px solid rgba(255, 255, 255, 0.2);
        padding: 10px 14px;
        border-radius: 6px;
        font-weight: 500;
        font-size: 0.85rem;
        cursor: pointer;
      }
      .btn-open-modal:hover {
        background: rgba(255, 255, 255, 0.12);
      }
      .sms-section {
        margin-top: 16px;
      }
      .sms-input {
        font-size: 1rem;
        letter-spacing: normal;
      }
      .sms-status {
        margin: 12px 0 0 0;
        font-size: 0.85rem;
        color: var(--vault-accent-soft);
      }
      .error-banner {
        margin-top: 20px;
        background: rgba(239, 68, 68, 0.15);
        border: 1px solid rgba(239, 68, 68, 0.3);
        color: var(--vault-danger-soft);
        border-radius: 6px;
        padding: 12px 16px;
        font-size: 0.9rem;
        text-align: left;
      }
      .verification-banner {
        margin-top: 24px;
        background: rgba(234, 179, 8, 0.12);
        border: 1px solid rgba(234, 179, 8, 0.4);
        color: var(--vault-warning-bright);
        border-radius: 8px;
        padding: 16px 20px;
        font-size: 0.9rem;
        line-height: 1.6;
      }
      .callback-banner {
        margin-top: 12px;
        background: rgba(239, 68, 68, 0.12);
        border: 2px solid rgba(239, 68, 68, 0.55);
        color: var(--vault-danger-surface);
        border-radius: 8px;
        padding: 16px 20px;
        font-size: 0.9rem;
        line-height: 1.6;
        text-align: left;
      }
      .callback-title {
        display: block;
        font-size: 1rem;
        letter-spacing: 0.04em;
        color: var(--vault-danger-soft);
        margin-bottom: 6px;
      }
      .callback-text {
        margin: 0;
      }
      .wire-revealed-card {
        background: var(--vault-background-deep);
        border: 1px solid rgba(34, 197, 94, 0.4);
        border-radius: 12px;
        padding: 32px;
        box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.6);
      }
      .revealed-header {
        display: flex;
        align-items: center;
        gap: 16px;
        margin-bottom: 20px;
      }
      .unlocked-icon {
        background: rgba(34, 197, 94, 0.15);
        padding: 10px;
        border-radius: 8px;
        display: flex;
      }
      .revealed-title {
        margin: 0;
        font-size: 1.3rem;
        font-weight: 700;
        color: var(--foreground);
      }
      .revealed-subtitle {
        margin: 4px 0 0 0;
        font-size: 0.85rem;
        color: var(--trust-badge-color);
      }
      .wire-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 16px;
        margin-bottom: 24px;
      }
      @media (max-width: 650px) {
        .wire-grid {
          grid-template-columns: 1fr;
        }
      }
      .wire-item {
        background: rgba(15, 23, 42, 0.8);
        padding: 14px;
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.08);
      }
      .wire-label {
        display: block;
        font-size: 0.75rem;
        color: var(--foreground-muted);
        margin-bottom: 6px;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .wire-value {
        font-size: 1.05rem;
        color: var(--foreground);
        font-weight: 600;
      }
      .beneficiary-val {
        color: var(--accent);
      }
      .code-val {
        font-family: monospace;
        letter-spacing: 0.05em;
        font-size: 1.15rem;
      }
      .revealed-footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: gap;
        gap: 16px;
        padding-top: 16px;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
      }
      .compliance-note {
        font-size: 0.8rem;
        color: var(--vault-text-subtle);
      }
      .btn-lock-again {
        background: transparent;
        border: 1px solid rgba(255, 255, 255, 0.2);
        color: var(--foreground-secondary);
        padding: 8px 16px;
        border-radius: 6px;
        font-size: 0.85rem;
        cursor: pointer;
      }
      .btn-lock-again:hover {
        background: rgba(255, 255, 255, 0.06);
      }
    `,
  ],
})
export class EscrowVerifyPageComponent implements OnInit, OnDestroy {
  private timer?: ReturnType<typeof setTimeout>;
  private generation = 0;
  token = '';
  manualOtp = '';

  isModalOpen = false;
  isValidating = false;

  errorMessage = '';
  wireDetails: WireInstructionResponseDto | null = null;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly api: PracticeVaultApiService
  ) {}

  ngOnInit(): void {
    const routeToken = this.route.snapshot.paramMap.get('token')?.trim();
    if (routeToken) {
      this.token = routeToken;
      return;
    }
    this.errorMessage = 'Escrow verification token is required.';
  }

  submitOtp(otpCode: string): void {
    if (!this.token) {
      this.errorMessage = 'Escrow verification token is required.';
      return;
    }
    this.errorMessage = '';
    if (this.isValidating) return;
    const generation = ++this.generation;
    this.isValidating = true;

    this.api
      .verifyEscrowOtp(this.token, {
        token: this.token,
        otpCode: otpCode.trim(),
      })
      .subscribe({
        next: (res) => {
          if (generation !== this.generation) return;
          this.manualOtp = '';
          this.timer = setTimeout(() => this.lockWire(), 60000);
          this.isValidating = false;
          this.isModalOpen = false;
          this.wireDetails = res;
        },
        error: (err) => {
          if (generation !== this.generation) return;
          this.isValidating = false;
          this.errorMessage =
            err?.error?.message ||
            'Verification failed. Check your account and authenticator code.';
        },
      });
  }

  lockWire(): void {
    this.wireDetails = null;
    this.manualOtp = '';
    this.generation++;
    this.isValidating = false;
    clearTimeout(this.timer);
    this.errorMessage = '';
  }

  @HostListener('document:visibilitychange')
  onVisibilityChange() {
    if (document.hidden) this.lockWire();
  }
  ngOnDestroy() {
    this.lockWire();
  }
}

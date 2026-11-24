import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { StoreService } from '../services/store.service';
import {
  Appointment,
  ApproveAppointmentDto,
  DenyAppointmentDto,
} from '@optimistic-tanuki/ui-models';
import { AgGridUiComponent, ColDef } from '@optimistic-tanuki/ag-grid-ui';
import { CommerceWorkspaceNavComponent } from './commerce-workspace-nav.component';
import { describeHttpError } from '../services/describe-http-error';
import {
  OwnerConfirmService,
  OwnerFilterBarComponent,
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';

@Component({
  selector: 'app-appointment-management',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    AgGridUiComponent,
    CommerceWorkspaceNavComponent,
    OwnerFilterBarComponent,
    OwnerPageHeaderComponent,
    OwnerStateComponent,
  ],
  templateUrl: './appointment-management.component.html',
  styleUrls: ['./appointment-management.component.scss'],
})
export class AppointmentManagementComponent implements OnInit {
  appointments: Appointment[] = [];
  filteredAppointments: Appointment[] = [];
  loading = false;
  /** A failed list load. Shown as an error with Retry, never as an empty list. */
  loadError: string | null = null;
  /** A failed action. */
  error: string | null = null;
  searchText = '';
  private readonly confirm = inject(OwnerConfirmService);
  statusFilter = 'all';
  selectedAppointment: Appointment | null = null;
  showApproveModal = false;
  showDenyModal = false;
  showInvoiceModal = false;
  gridHeight = '560px';

  approveForm: ApproveAppointmentDto = {
    hourlyRate: undefined,
    notes: '',
  };

  denyForm: DenyAppointmentDto = {
    denialReason: '',
  };

  generatedInvoice: any = null;

  columnDefs: ColDef[] = [
    { field: 'title', headerName: 'Title', minWidth: 180 },
    { field: 'userId', headerName: 'User ID', minWidth: 160 },
    {
      field: 'startTime',
      headerName: 'Start',
      minWidth: 180,
      valueFormatter: (params) => this.formatDate(params.value),
    },
    {
      field: 'endTime',
      headerName: 'End',
      minWidth: 180,
      valueFormatter: (params) => this.formatDate(params.value),
    },
    {
      headerName: 'Duration',
      minWidth: 120,
      valueGetter: (params) => this.calculateDuration(params.data),
    },
    {
      field: 'status',
      headerName: 'Status',
      minWidth: 140,
    },
    {
      headerName: 'Total Cost',
      minWidth: 130,
      valueFormatter: (params) =>
        params.data?.totalCost
          ? `$${Number(params.data.totalCost).toFixed(2)}`
          : '-',
    },
    {
      headerName: 'Actions',
      minWidth: 320,
      sortable: false,
      filter: false,
      cellRenderer: (params: any) => {
        const container = document.createElement('div');
        container.style.display = 'flex';
        container.style.flexWrap = 'wrap';
        container.style.gap = '8px';
        const appointment = params.data as Appointment;

        const addButton = (label: string, handler: () => void) => {
          const button = document.createElement('button');
          button.textContent = label;
          button.className = 'ag-grid-action-button';
          button.addEventListener('click', handler);
          container.appendChild(button);
        };

        if (appointment.status === 'pending') {
          addButton('Approve', () => this.openApproveModal(appointment));
          addButton('Deny', () => this.openDenyModal(appointment));
        }
        if (appointment.status === 'approved') {
          addButton('Complete', () => this.completeAppointment(appointment));
        }
        if (
          appointment.status === 'pending' ||
          appointment.status === 'approved'
        ) {
          addButton('Cancel', () => this.cancelAppointment(appointment));
        }
        if (
          appointment.status === 'completed' &&
          !appointment.isFreeConsultation
        ) {
          addButton('Invoice', () => this.generateInvoice(appointment));
        }
        return container;
      },
    },
  ];

  constructor(private storeService: StoreService) {}

  ngOnInit(): void {
    this.loadAppointments();
  }

  loadAppointments(): void {
    this.loading = true;
    this.error = null;
    this.loadError = null;

    this.storeService.getAppointments().subscribe({
      next: (appointments) => {
        this.appointments = appointments;
        this.filterAppointments();
        this.loading = false;
      },
      error: (err) => {
        this.loadError = describeHttpError(err, 'Failed to load appointments');
        this.loading = false;
      },
    });
  }

  filterAppointments(): void {
    const query = this.searchText.toLowerCase();
    this.filteredAppointments = this.appointments.filter(
      (a) =>
        (this.statusFilter === 'all' || a.status === this.statusFilter) &&
        (!query ||
          String(a.title ?? '')
            .toLowerCase()
            .includes(query) ||
          String(a.userId ?? '')
            .toLowerCase()
            .includes(query))
    );
  }

  onSearch(text: string): void {
    this.searchText = text.trim();
    this.filterAppointments();
  }

  clearFilters(): void {
    this.searchText = '';
    this.statusFilter = 'all';
    this.filterAppointments();
  }

  onStatusFilterChange(): void {
    this.filterAppointments();
  }

  get gridAppointments(): Appointment[] {
    return this.filteredAppointments;
  }

  openApproveModal(appointment: Appointment): void {
    this.selectedAppointment = appointment;
    this.approveForm = {
      hourlyRate: appointment.hourlyRate,
      notes: '',
    };
    this.showApproveModal = true;
  }

  closeApproveModal(): void {
    this.showApproveModal = false;
    this.selectedAppointment = null;
    this.approveForm = { hourlyRate: undefined, notes: '' };
  }

  approveAppointment(): void {
    if (!this.selectedAppointment) return;

    this.loading = true;
    this.error = null;

    this.storeService
      .approveAppointment(this.selectedAppointment.id, this.approveForm)
      .subscribe({
        next: () => {
          this.closeApproveModal();
          this.loadAppointments();
        },
        error: (err) => {
          this.error = describeHttpError(err, 'Failed to approve appointment');
          this.loading = false;
        },
      });
  }

  openDenyModal(appointment: Appointment): void {
    this.selectedAppointment = appointment;
    this.denyForm = { denialReason: '' };
    this.showDenyModal = true;
  }

  closeDenyModal(): void {
    this.showDenyModal = false;
    this.selectedAppointment = null;
    this.denyForm = { denialReason: '' };
  }

  denyAppointment(): void {
    if (!this.selectedAppointment) return;

    this.loading = true;
    this.error = null;

    this.storeService
      .denyAppointment(this.selectedAppointment.id, this.denyForm)
      .subscribe({
        next: () => {
          this.closeDenyModal();
          this.loadAppointments();
        },
        error: (err) => {
          this.error = describeHttpError(err, 'Failed to deny appointment');
          this.loading = false;
        },
      });
  }

  /** Reversible bookkeeping, so a plain confirmation is enough. */
  async completeAppointment(appointment: Appointment): Promise<void> {
    const { confirmed } = await this.confirm.confirm({
      level: 'plain',
      title: 'Complete appointment',
      body: `Mark "${appointment.title}" as completed? It can then be invoiced.`,
      confirmLabel: 'Mark completed',
    });
    if (!confirmed) return;

    this.loading = true;
    this.error = null;

    this.storeService.completeAppointment(appointment.id).subscribe({
      next: () => {
        this.loadAppointments();
      },
      error: (err) => {
        this.error = describeHttpError(err, 'Failed to complete appointment');
        this.loading = false;
      },
    });
  }

  /**
   * Cancelling affects the customer. The cancel call carries no reason field,
   * so this is a destructive plain confirmation rather than a reason one.
   */
  async cancelAppointment(appointment: Appointment): Promise<void> {
    const { confirmed } = await this.confirm.confirm({
      level: 'plain',
      title: 'Cancel appointment',
      body: `Cancel "${appointment.title}"? The customer's booking is cancelled and the time is released.`,
      confirmLabel: 'Cancel appointment',
      destructive: true,
    });
    if (!confirmed) return;

    this.loading = true;
    this.error = null;

    this.storeService.cancelAppointment(appointment.id).subscribe({
      next: () => {
        this.loadAppointments();
      },
      error: (err) => {
        this.error = describeHttpError(err, 'Failed to cancel appointment');
        this.loading = false;
      },
    });
  }

  generateInvoice(appointment: Appointment): void {
    this.loading = true;
    this.error = null;

    this.storeService.generateInvoice(appointment.id).subscribe({
      next: (invoice) => {
        this.generatedInvoice = invoice;
        this.showInvoiceModal = true;
        this.loading = false;
      },
      error: (err) => {
        this.error = describeHttpError(err, 'Failed to generate invoice');
        this.loading = false;
      },
    });
  }

  closeInvoiceModal(): void {
    this.showInvoiceModal = false;
    this.generatedInvoice = null;
  }

  getStatusClass(status: string): string {
    const statusMap: { [key: string]: string } = {
      pending: 'status-pending',
      approved: 'status-approved',
      denied: 'status-denied',
      cancelled: 'status-cancelled',
      completed: 'status-completed',
    };
    return statusMap[status] || '';
  }

  formatDate(date: Date): string {
    return new Date(date).toLocaleString();
  }

  calculateDuration(appointment: Appointment): string {
    const start = new Date(appointment.startTime);
    const end = new Date(appointment.endTime);
    const durationMs = end.getTime() - start.getTime();
    const hours = Math.floor(durationMs / (1000 * 60 * 60));
    const minutes = Math.floor((durationMs % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}h ${minutes}m`;
  }
}

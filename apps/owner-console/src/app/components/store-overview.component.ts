import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Appointment } from '@optimistic-tanuki/ui-models';
import { BusinessSiteAdminService } from '../services/business-site-admin.service';
import {
  Donation,
  Order,
  Product,
  StoreService,
  Subscription,
} from '../services/store.service';
import { OperatorQueuePanelComponent } from './operator-queue-panel.component';
import { CommerceWorkspaceNavComponent } from './commerce-workspace-nav.component';
import {
  OperatorQueueItem,
  OperatorQueueService,
} from '../services/operator-queue.service';
import { describeHttpError } from '../services/describe-http-error';
import {
  OwnerConfirmService,
  OwnerFilterBarComponent,
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';

type CommerceLane =
  | 'all'
  | 'appointments'
  | 'orders'
  | 'subscriptions'
  | 'catalog';
type AppointmentBulkAction = 'approve' | 'cancel';
type CommerceViewPreset = 'all' | 'approval' | 'fulfillment' | 'catalog';

interface CommerceBacklogItem {
  id: string;
  lane: Exclude<CommerceLane, 'all'>;
  title: string;
  detail: string;
  status: string;
  severity: 'high' | 'medium' | 'low';
  route: string;
}

interface CommerceExceptionItem {
  kind: 'appointment-approval' | 'fulfillment-exception' | 'catalog-readiness';
  title: string;
  detail: string;
  route: string;
  severity: 'high' | 'medium';
}

const COMMERCE_WORKSPACE_VIEW_KEY = 'owner-console.commerce-workspace.view';

@Component({
  selector: 'app-store-overview',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    OperatorQueuePanelComponent,
    CommerceWorkspaceNavComponent,
    OwnerFilterBarComponent,
    OwnerPageHeaderComponent,
    OwnerStateComponent,
  ],
  templateUrl: './store-overview.component.html',
  styleUrls: ['./store-overview.component.scss'],
})
export class StoreOverviewComponent implements OnInit {
  queueItems: OperatorQueueItem[] = [];
  appointments: Appointment[] = [];
  donations: Donation[] = [];
  orders: Order[] = [];
  products: Product[] = [];
  subscriptions: Subscription[] = [];
  catalogSource: 'manual' | 'store' = 'manual';
  storefrontEnabled = false;
  backlogFilter: CommerceLane = 'all';
  activeViewPreset: CommerceViewPreset = 'all';
  bulkOrderStatus: 'pending' | 'processing' | 'completed' | 'cancelled' =
    'processing';
  bulkAppointmentAction: AppointmentBulkAction = 'approve';
  loading = false;
  /** True once the workspace data has loaded at least once. */
  loadedOnce = false;
  /** A failed load. Shown as an error with Retry, never as zero counts. */
  loadError: string | null = null;
  /** A failed action. */
  error: string | null = null;
  searchText = '';
  private readonly confirm = inject(OwnerConfirmService);
  successMessage: string | null = null;
  private readonly selectedAppointmentIds = new Set<string>();
  private readonly selectedOrderIds = new Set<string>();

  constructor(
    private readonly storeService: StoreService,
    private readonly operatorQueueService: OperatorQueueService,
    private readonly businessSiteAdminService: BusinessSiteAdminService
  ) {}

  ngOnInit(): void {
    this.restoreViewPreset();
    this.loadData();
    this.loadQueue();
  }

  loadQueue(): void {
    this.operatorQueueService.getQueueByDomain('Commerce').subscribe({
      next: (items) => {
        this.queueItems = items;
      },
      error: () => {
        this.queueItems = [];
      },
    });
  }

  loadData(): void {
    this.loading = true;
    this.error = null;
    this.loadError = null;
    this.successMessage = null;

    this.businessSiteAdminService.getSiteConfig().subscribe({
      next: (siteConfigResponse) => {
        this.catalogSource =
          siteConfigResponse.config?.serviceCatalog?.source ?? 'manual';
        this.storefrontEnabled =
          siteConfigResponse.config?.features?.store?.enabled ?? false;

        this.storeService.getDonations().subscribe({
          next: (donations) => {
            this.donations = donations;
          },
          error: (err) => {
            this.handleLoadError(err);
          },
        });

        this.storeService.getSubscriptions().subscribe({
          next: (subscriptions) => {
            this.subscriptions = subscriptions;
          },
          error: (err) => {
            this.handleLoadError(err);
          },
        });

        this.storeService.getAppointments().subscribe({
          next: (appointments) => {
            this.appointments = appointments;
          },
          error: (err) => {
            this.handleLoadError(err);
          },
        });

        this.storeService.getOrders().subscribe({
          next: (orders) => {
            this.orders = orders;
          },
          error: (err) => {
            this.handleLoadError(err);
          },
        });

        this.storeService.getConfiguredProducts().subscribe({
          next: (products) => {
            this.products = products;
            this.loadedOnce = true;
            this.loading = false;
          },
          error: (err) => {
            this.handleLoadError(err);
          },
        });
      },
      error: (err) => {
        this.handleLoadError(err);
      },
    });
  }

  get totalDonationsCents(): number {
    return this.donations.reduce(
      (sum, donation) => sum + Number(donation.amountCents),
      0
    );
  }

  get activeSubscriptions(): number {
    return this.subscriptions.filter(
      (subscription) => subscription.status === 'active'
    ).length;
  }

  get pendingAppointments(): Appointment[] {
    return this.appointments.filter(
      (appointment) => appointment.status === 'pending'
    );
  }

  get confirmedAppointments(): Appointment[] {
    return this.appointments.filter(
      (appointment) => appointment.status === 'approved'
    );
  }

  get fulfillmentBacklog(): Order[] {
    return this.orders.filter(
      (order) => order.status === 'pending' || order.status === 'processing'
    );
  }

  get serviceProducts(): Product[] {
    return this.products.filter(
      (product) => product.type === 'service' && product.active
    );
  }

  get publishReadyServiceProducts(): Product[] {
    return this.serviceProducts.filter(
      (product) =>
        !!product.description?.trim() && Number(product.priceCents) > 0
    );
  }

  get catalogReadinessIssues(): string[] {
    const issues: string[] = [];

    if (this.catalogSource !== 'store') {
      return issues;
    }

    if (!this.serviceProducts.length) {
      issues.push('Store mode requires at least one active service product.');
    }

    if (this.serviceProducts.some((product) => !product.description?.trim())) {
      issues.push('Service products need public-facing descriptions.');
    }

    if (
      this.serviceProducts.some((product) => Number(product.priceCents) <= 0)
    ) {
      issues.push('Service products need pricing greater than zero.');
    }

    return issues;
  }

  get catalogReadinessLabel(): string {
    if (this.catalogSource !== 'store') {
      return 'Manual mode';
    }

    return this.catalogReadinessIssues.length ? 'Attention needed' : 'Ready';
  }

  get exceptionBoard(): CommerceExceptionItem[] {
    const items: CommerceExceptionItem[] = [];

    if (this.pendingAppointments.length > 0) {
      items.push({
        kind: 'appointment-approval',
        title: 'Appointment approvals waiting',
        detail: `${this.pendingAppointments.length} appointment${
          this.pendingAppointments.length === 1 ? '' : 's'
        } still need an operator decision.`,
        route: '/dashboard/store/appointments',
        severity: 'high',
      });
    }

    if (this.fulfillmentBacklog.length > 0) {
      items.push({
        kind: 'fulfillment-exception',
        title: 'Fulfillment backlog is active',
        detail: `${this.fulfillmentBacklog.length} order${
          this.fulfillmentBacklog.length === 1 ? '' : 's'
        } are still pending or processing.`,
        route: '/dashboard/store/orders',
        severity: 'high',
      });
    }

    if (this.catalogReadinessIssues.length > 0) {
      items.push({
        kind: 'catalog-readiness',
        title: 'Catalog is blocked',
        detail: `Catalog is blocked by ${
          this.catalogReadinessIssues.length
        } readiness issue${
          this.catalogReadinessIssues.length === 1 ? '' : 's'
        }.`,
        route: '/dashboard/store/business-site',
        severity: 'medium',
      });
    }

    return items;
  }

  get backlogItems(): CommerceBacklogItem[] {
    const appointmentItems = this.appointments
      .filter(
        (appointment) =>
          appointment.status === 'pending' || appointment.status === 'approved'
      )
      .map<CommerceBacklogItem>((appointment) => ({
        id: `appointment-${appointment.id}`,
        lane: 'appointments',
        title: appointment.title,
        detail:
          appointment.status === 'pending'
            ? 'Awaiting approval decision.'
            : 'Approved service appointment is scheduled.',
        status: appointment.status,
        severity: appointment.status === 'pending' ? 'high' : 'medium',
        route: '/dashboard/store/appointments',
      }));

    const orderItems = this.fulfillmentBacklog.map<CommerceBacklogItem>(
      (order) => ({
        id: `order-${order.id}`,
        lane: 'orders',
        title: order.id,
        detail: `${this.getTotalItems(order)} item(s) waiting in ${
          order.status
        }.`,
        status: order.status,
        severity: order.status === 'pending' ? 'high' : 'medium',
        route: '/dashboard/store/orders',
      })
    );

    const catalogItems: CommerceBacklogItem[] =
      this.catalogSource === 'store' && this.catalogReadinessIssues.length > 0
        ? this.catalogReadinessIssues.map((issue, index) => ({
            id: `catalog-${index}`,
            lane: 'catalog',
            title: 'Catalog readiness',
            detail: issue,
            status: 'attention',
            severity: 'medium',
            route: '/dashboard/store/business-site',
          }))
        : [];

    return [...appointmentItems, ...orderItems, ...catalogItems];
  }

  get filteredBacklogItems(): CommerceBacklogItem[] {
    const term = this.searchText.trim().toLowerCase();
    return this.backlogItems.filter(
      (item) =>
        (this.backlogFilter === 'all' || item.lane === this.backlogFilter) &&
        (!term || `${item.title} ${item.detail}`.toLowerCase().includes(term))
    );
  }

  onSearch(query: string): void {
    this.searchText = query;
  }

  clearFilters(): void {
    this.searchText = '';
    this.backlogFilter = 'all';
    this.activeViewPreset = 'all';
  }

  setBacklogFilter(filter: CommerceLane): void {
    this.backlogFilter = filter;
  }

  applyViewPreset(preset: CommerceViewPreset): void {
    this.activeViewPreset = preset;
    switch (preset) {
      case 'approval':
        this.backlogFilter = 'appointments';
        break;
      case 'fulfillment':
        this.backlogFilter = 'orders';
        break;
      case 'catalog':
        this.backlogFilter = 'catalog';
        break;
      default:
        this.backlogFilter = 'all';
        break;
    }
    localStorage.setItem(COMMERCE_WORKSPACE_VIEW_KEY, preset);
  }

  isAppointmentSelected(appointmentId: string): boolean {
    return this.selectedAppointmentIds.has(appointmentId);
  }

  toggleAppointmentSelection(appointmentId: string, checked: boolean): void {
    if (checked) {
      this.selectedAppointmentIds.add(appointmentId);
      return;
    }

    this.selectedAppointmentIds.delete(appointmentId);
  }

  selectedPendingAppointmentCount(): number {
    return this.pendingAppointments.filter((appointment) =>
      this.selectedAppointmentIds.has(appointment.id)
    ).length;
  }

  async applyBulkAppointmentAction(): Promise<void> {
    const selectedAppointments = this.pendingAppointments.filter(
      (appointment) => this.selectedAppointmentIds.has(appointment.id)
    );

    if (!selectedAppointments.length) {
      this.error =
        'Select at least one pending appointment before applying a bulk action.';
      return;
    }

    // Cancelling many customers' appointments at once is hard to undo, so it
    // asks for a typed phrase. Approving does not.
    if (this.bulkAppointmentAction === 'cancel') {
      const count = selectedAppointments.length;
      const { confirmed } = await this.confirm.confirm({
        level: 'typed',
        title: 'Cancel selected appointments',
        body: `This cancels ${count} appointment${
          count === 1 ? '' : 's'
        } and cannot be undone from here.`,
        confirmLabel: 'Cancel appointments',
        typedPhrase: `CANCEL ${count} APPOINTMENT${count === 1 ? '' : 'S'}`,
        destructive: true,
      });
      if (!confirmed) return;
    }

    this.loading = true;
    this.error = null;
    this.successMessage = null;

    let completed = 0;
    selectedAppointments.forEach((appointment) => {
      const request =
        this.bulkAppointmentAction === 'approve'
          ? this.storeService.approveAppointment(appointment.id, {
              hourlyRate: appointment.hourlyRate,
              notes: 'Approved from commerce workspace',
            })
          : this.storeService.cancelAppointment(appointment.id);

      request.subscribe({
        next: (updatedAppointment) => {
          this.appointments = this.appointments.map((currentAppointment) =>
            currentAppointment.id === updatedAppointment.id
              ? updatedAppointment
              : currentAppointment
          );
          completed += 1;
          if (completed === selectedAppointments.length) {
            this.loading = false;
            this.successMessage = `${
              this.bulkAppointmentAction === 'approve'
                ? 'Approved'
                : 'Cancelled'
            } ${selectedAppointments.length} appointment${
              selectedAppointments.length === 1 ? '' : 's'
            } from the commerce workspace.`;
            this.selectedAppointmentIds.clear();
          }
        },
        error: (err) => {
          this.loading = false;
          this.error = describeHttpError(
            err,
            'Failed to apply bulk appointment action'
          );
        },
      });
    });
  }

  isOrderSelected(orderId: string): boolean {
    return this.selectedOrderIds.has(orderId);
  }

  toggleOrderSelection(orderId: string, checked: boolean): void {
    if (checked) {
      this.selectedOrderIds.add(orderId);
      return;
    }

    this.selectedOrderIds.delete(orderId);
  }

  selectedFulfillmentCount(): number {
    return this.fulfillmentBacklog.filter((order) =>
      this.selectedOrderIds.has(order.id)
    ).length;
  }

  async applyBulkOrderStatus(): Promise<void> {
    const selectedOrders = this.fulfillmentBacklog.filter((order) =>
      this.selectedOrderIds.has(order.id)
    );

    if (!selectedOrders.length) {
      this.error =
        'Select at least one fulfillment order before applying a bulk action.';
      return;
    }

    if (this.bulkOrderStatus === 'cancelled') {
      const count = selectedOrders.length;
      const { confirmed } = await this.confirm.confirm({
        level: 'plain',
        title: 'Cancel selected orders',
        body: `Mark ${count} order${count === 1 ? '' : 's'} as cancelled?`,
        confirmLabel: 'Cancel orders',
        destructive: true,
      });
      if (!confirmed) return;
    }

    this.loading = true;
    this.error = null;
    this.successMessage = null;

    let completed = 0;
    selectedOrders.forEach((order) => {
      this.storeService
        .updateOrder(order.id, { status: this.bulkOrderStatus })
        .subscribe({
          next: (updatedOrder) => {
            this.orders = this.orders.map((currentOrder) =>
              currentOrder.id === updatedOrder.id ? updatedOrder : currentOrder
            );
            completed += 1;
            if (completed === selectedOrders.length) {
              this.loading = false;
              this.successMessage = `Updated ${
                selectedOrders.length
              } fulfillment order${selectedOrders.length === 1 ? '' : 's'} to ${
                this.bulkOrderStatus
              }.`;
              this.selectedOrderIds.clear();
            }
          },
          error: (err) => {
            this.loading = false;
            this.error = describeHttpError(
              err,
              'Failed to apply bulk order status update'
            );
          },
        });
    });
  }

  /**
   * Cancelling affects the customer. The cancel call carries no reason field,
   * so this is a destructive plain confirmation rather than a reason one.
   */
  async cancelSubscription(subscription: Subscription): Promise<void> {
    const { confirmed } = await this.confirm.confirm({
      level: 'plain',
      title: 'Cancel subscription',
      body: `Cancel the ${
        subscription.product?.name || 'selected'
      } subscription? The customer is no longer billed.`,
      confirmLabel: 'Cancel subscription',
      destructive: true,
    });
    if (!confirmed) return;

    this.loading = true;
    this.error = null;
    this.successMessage = null;
    this.storeService.cancelSubscription(subscription.id).subscribe({
      next: () => {
        this.loadData();
      },
      error: (err) => {
        this.error = describeHttpError(err, 'Failed to cancel subscription');
        this.loading = false;
      },
    });
  }

  laneLabel(filter: CommerceLane): string {
    switch (filter) {
      case 'appointments':
        return 'Appointments';
      case 'orders':
        return 'Orders';
      case 'subscriptions':
        return 'Subscriptions';
      case 'catalog':
        return 'Catalog';
      default:
        return 'All backlog';
    }
  }

  backlogClass(item: CommerceBacklogItem): string {
    return `severity-${item.severity}`;
  }

  exceptionClass(item: CommerceExceptionItem): string {
    return `severity-${item.severity}`;
  }

  appointmentBacklogId(item: CommerceBacklogItem): string {
    return item.id.replace('appointment-', '');
  }

  orderBacklogId(item: CommerceBacklogItem): string {
    return item.title;
  }

  orderValueTotalCents(): number {
    return this.fulfillmentBacklog.reduce(
      (sum, order) => sum + Number(order.totalCents),
      0
    );
  }

  getTotalItems(order: Order): number {
    return order.items.reduce((sum, item) => sum + item.quantity, 0);
  }

  getStatusClass(status: string): string {
    const statusMap: { [key: string]: string } = {
      active: 'status-active',
      approved: 'status-approved',
      attention: 'status-attention',
      cancelled: 'status-cancelled',
      completed: 'status-completed',
      expired: 'status-expired',
      failed: 'status-failed',
      pending: 'status-pending',
      processing: 'status-processing',
    };
    return statusMap[status] || '';
  }

  private handleLoadError(error: unknown): void {
    this.loadError =
      error instanceof Error &&
      error.message.startsWith('Select a store catalog')
        ? error.message
        : describeHttpError(error, 'Failed to load commerce workspace data');
    this.loading = false;
  }

  private restoreViewPreset(): void {
    const preset = localStorage.getItem(COMMERCE_WORKSPACE_VIEW_KEY);
    if (
      preset === 'all' ||
      preset === 'approval' ||
      preset === 'fulfillment' ||
      preset === 'catalog'
    ) {
      this.applyViewPreset(preset);
    }
  }
}

import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { StoreService, Order } from '../services/store.service';
import { UpdateOrderDto } from '@optimistic-tanuki/ui-models';
import { AgGridUiComponent, ColDef } from '@optimistic-tanuki/ag-grid-ui';
import { CommerceWorkspaceNavComponent } from './commerce-workspace-nav.component';
import { describeHttpError } from '../services/describe-http-error';
import {
  OwnerFilterBarComponent,
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';

@Component({
  selector: 'app-order-management',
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
  templateUrl: './order-management.component.html',
  styleUrls: ['./order-management.component.scss'],
})
export class OrderManagementComponent implements OnInit {
  orders: Order[] = [];
  selectedOrder: Order | null = null;
  loading = false;
  /** A failed list load. Shown as an error with Retry, never as an empty list. */
  loadError: string | null = null;
  /** A failed status update. */
  error: string | null = null;
  searchText = '';
  filterStatus = 'all';
  gridHeight = '520px';

  columnDefs: ColDef[] = [
    {
      field: 'id',
      headerName: 'Order ID',
      minWidth: 160,
      valueFormatter: (params) =>
        typeof params.value === 'string'
          ? `${params.value.substring(0, 8)}...`
          : '',
    },
    {
      field: 'createdAt',
      headerName: 'Date',
      minWidth: 180,
      valueFormatter: (params) =>
        params.value ? new Date(params.value).toLocaleString() : '',
    },
    {
      field: 'userId',
      headerName: 'User ID',
      minWidth: 160,
      valueFormatter: (params) =>
        typeof params.value === 'string'
          ? `${params.value.substring(0, 8)}...`
          : '',
    },
    {
      headerName: 'Items',
      minWidth: 110,
      valueGetter: (params) => this.getTotalItems(params.data),
    },
    {
      field: 'totalCents',
      headerName: 'Total',
      minWidth: 130,
      valueFormatter: (params) =>
        `${params.data?.currency ?? 'USD'} $${(
          Number(params.value ?? 0) / 100
        ).toFixed(2)}`,
    },
    {
      field: 'status',
      headerName: 'Status',
      minWidth: 140,
    },
    {
      headerName: 'Actions',
      minWidth: 220,
      sortable: false,
      filter: false,
      cellRenderer: (params: any) => {
        const container = document.createElement('div');
        container.style.display = 'flex';
        container.style.gap = '8px';

        const viewButton = document.createElement('button');
        viewButton.textContent = 'View';
        viewButton.className = 'ag-grid-action-button';
        viewButton.addEventListener('click', () => this.viewOrder(params.data));
        container.appendChild(viewButton);

        const statusSelect = document.createElement('select');
        statusSelect.className = 'ag-grid-inline-select';
        ['pending', 'processing', 'completed', 'cancelled'].forEach(
          (status) => {
            const option = document.createElement('option');
            option.value = status;
            option.text = status;
            option.selected = params.data?.status === status;
            statusSelect.appendChild(option);
          }
        );
        statusSelect.addEventListener('change', (event) => {
          this.updateOrderStatus(
            params.data,
            (event.target as HTMLSelectElement).value
          );
        });
        container.appendChild(statusSelect);

        return container;
      },
    },
  ];

  constructor(private storeService: StoreService) {}

  ngOnInit(): void {
    this.loadOrders();
  }

  loadOrders(): void {
    this.loading = true;
    this.error = null;
    this.loadError = null;
    this.storeService.getOrders().subscribe({
      next: (orders) => {
        this.orders = orders;
        this.loading = false;
      },
      error: (err) => {
        this.loadError = describeHttpError(err, 'Failed to load orders');
        this.loading = false;
      },
    });
  }

  private filtered: { key: string; source: Order[]; rows: Order[] } | null =
    null;

  /** Memoised so the grid is not handed a new array on every change detection. */
  get filteredOrders(): Order[] {
    const key = `${this.filterStatus}|${this.searchText}`;
    if (this.filtered?.key === key && this.filtered.source === this.orders) {
      return this.filtered.rows;
    }
    const query = this.searchText.toLowerCase();
    const rows = this.orders.filter(
      (order) =>
        (this.filterStatus === 'all' || order.status === this.filterStatus) &&
        (!query ||
          order.id.toLowerCase().includes(query) ||
          String(order.userId ?? '')
            .toLowerCase()
            .includes(query))
    );
    this.filtered = { key, source: this.orders, rows };
    return rows;
  }

  onSearch(text: string): void {
    this.searchText = text.trim();
  }

  clearFilters(): void {
    this.searchText = '';
    this.filterStatus = 'all';
  }

  get gridOrders(): Order[] {
    return this.filteredOrders;
  }

  viewOrder(order: Order): void {
    this.selectedOrder = order;
  }

  closeOrderDetails(): void {
    this.selectedOrder = null;
  }

  updateOrderStatus(order: Order, newStatus: string): void {
    this.loading = true;
    this.error = null;
    const dto: UpdateOrderDto = { status: newStatus };

    this.storeService.updateOrder(order.id, dto).subscribe({
      next: () => {
        this.loadOrders();
        if (this.selectedOrder?.id === order.id) {
          this.selectedOrder.status = newStatus;
        }
        this.loading = false;
      },
      error: (err) => {
        this.error = describeHttpError(err, 'Failed to update order status');
        this.loading = false;
      },
    });
  }

  getStatusClass(status: string): string {
    const statusMap: { [key: string]: string } = {
      pending: 'status-pending',
      processing: 'status-processing',
      completed: 'status-completed',
      cancelled: 'status-cancelled',
    };
    return statusMap[status] || '';
  }

  getTotalItems(order: Order): number {
    return order.items.reduce((sum, item) => sum + item.quantity, 0);
  }
}

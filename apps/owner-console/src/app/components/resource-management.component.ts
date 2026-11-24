import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { StoreService } from '../services/store.service';
import {
  Resource,
  CreateResourceDto,
  UpdateResourceDto,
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

type ResourceFilter = 'all' | 'room' | 'equipment' | 'vehicle' | 'inactive';

type ResourceForm = (CreateResourceDto & { id?: string }) & {
  amenitiesText: string;
};

@Component({
  selector: 'app-resource-management',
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
  templateUrl: './resource-management.component.html',
  styleUrls: ['./resource-management.component.scss'],
})
export class ResourceManagementComponent implements OnInit {
  readonly filters: ResourceFilter[] = [
    'all',
    'room',
    'equipment',
    'vehicle',
    'inactive',
  ];

  filter: ResourceFilter = 'all';
  resources: Resource[] = [];
  selectedResource: Resource | null = null;
  isEditing = false;
  isCreating = false;
  loading = false;
  /** A failed list load. Shown as an error with Retry, never as an empty list. */
  loadError: string | null = null;
  /** A failed save or delete. */
  error: string | null = null;
  searchText = '';
  private readonly confirm = inject(OwnerConfirmService);
  gridHeight = '560px';

  resourceForm: ResourceForm = this.getEmptyForm();

  constructor(private storeService: StoreService) {}

  columnDefs: ColDef[] = [
    { field: 'name', headerName: 'Name', minWidth: 180 },
    { field: 'type', headerName: 'Type', minWidth: 120 },
    {
      field: 'location',
      headerName: 'Location',
      minWidth: 140,
      valueFormatter: (params) => params.value || 'N/A',
    },
    {
      field: 'capacity',
      headerName: 'Capacity',
      minWidth: 110,
      valueFormatter: (params) => params.value ?? 'N/A',
    },
    {
      field: 'hourlyRate',
      headerName: 'Rate',
      minWidth: 120,
      valueFormatter: (params) =>
        params.value != null ? `$${params.value}` : 'N/A',
    },
    {
      field: 'isActive',
      headerName: 'Status',
      minWidth: 120,
      valueFormatter: (params) => (params.value ? 'Active' : 'Inactive'),
    },
    {
      headerName: 'Actions',
      minWidth: 180,
      sortable: false,
      filter: false,
      cellRenderer: (params: any) => {
        const container = document.createElement('div');
        container.style.display = 'flex';
        container.style.gap = '8px';

        const editButton = document.createElement('button');
        editButton.textContent = 'Edit';
        editButton.className = 'ag-grid-action-button';
        editButton.addEventListener('click', () =>
          this.startEdit(params.data as Resource)
        );
        container.appendChild(editButton);

        const deleteButton = document.createElement('button');
        deleteButton.textContent = 'Delete';
        deleteButton.className = 'ag-grid-action-button ag-grid-delete-button';
        deleteButton.addEventListener('click', () =>
          this.deleteResource(params.data as Resource)
        );
        container.appendChild(deleteButton);

        return container;
      },
    },
  ];

  ngOnInit(): void {
    this.loadResources();
  }

  loadResources(): void {
    this.loading = true;
    this.error = null;
    this.loadError = null;
    this.storeService.getResources().subscribe({
      next: (resources) => {
        this.resources = resources;
        this.loading = false;
      },
      error: (err) => {
        this.loadError = describeHttpError(err, 'Failed to load resources');
        this.loading = false;
      },
    });
  }

  private filtered: {
    key: string;
    source: Resource[];
    rows: Resource[];
  } | null = null;

  /** Memoised so the grid is not handed a new array on every change detection. */
  get filteredResources(): Resource[] {
    const key = `${this.filter}|${this.searchText}`;
    if (this.filtered?.key === key && this.filtered.source === this.resources) {
      return this.filtered.rows;
    }
    let rows: Resource[];
    switch (this.filter) {
      case 'inactive':
        rows = this.resources.filter((resource) => !resource.isActive);
        break;
      case 'room':
      case 'equipment':
      case 'vehicle':
        rows = this.resources.filter(
          (resource) => resource.type === this.filter
        );
        break;
      default:
        rows = this.resources;
    }
    const query = this.searchText.toLowerCase();
    if (query) {
      rows = rows.filter(
        (resource) =>
          resource.name.toLowerCase().includes(query) ||
          String(resource.location ?? '')
            .toLowerCase()
            .includes(query)
      );
    }
    this.filtered = { key, source: this.resources, rows };
    return rows;
  }

  onSearch(text: string): void {
    this.searchText = text.trim();
  }

  clearFilters(): void {
    this.searchText = '';
    this.filter = 'all';
  }

  get activeResourceCount(): number {
    return this.resources.filter((resource) => resource.isActive).length;
  }

  get inactiveResourceCount(): number {
    return this.resources.filter((resource) => !resource.isActive).length;
  }

  setFilter(filter: ResourceFilter): void {
    this.filter = filter;
  }

  get gridResources(): Resource[] {
    return this.filteredResources;
  }

  startCreate(): void {
    this.isCreating = true;
    this.isEditing = false;
    this.selectedResource = null;
    this.resourceForm = this.getEmptyForm();
  }

  startEdit(resource: Resource): void {
    this.isEditing = true;
    this.isCreating = false;
    this.selectedResource = resource;
    this.resourceForm = {
      id: resource.id,
      name: resource.name,
      type: resource.type,
      description: resource.description ?? '',
      location: resource.location ?? '',
      capacity: resource.capacity,
      amenitiesText: (resource.amenities ?? []).join(', '),
      hourlyRate: resource.hourlyRate,
      isActive: resource.isActive,
      imageUrl: resource.imageUrl ?? '',
    };
  }

  cancelEdit(): void {
    this.isCreating = false;
    this.isEditing = false;
    this.selectedResource = null;
    this.resourceForm = this.getEmptyForm();
  }

  saveResource(): void {
    if (this.isCreating) {
      this.createResource();
    } else if (this.isEditing && this.selectedResource) {
      this.updateResource();
    }
  }

  createResource(): void {
    this.loading = true;
    this.error = null;

    const dto: CreateResourceDto = this.toCreateDto();
    this.storeService.createResource(dto).subscribe({
      next: () => {
        this.loadResources();
        this.cancelEdit();
        this.loading = false;
      },
      error: (err) => {
        this.error = describeHttpError(err, 'Failed to create resource');
        this.loading = false;
      },
    });
  }

  updateResource(): void {
    if (!this.selectedResource) {
      return;
    }

    this.loading = true;
    this.error = null;

    const dto: UpdateResourceDto = this.toUpdateDto();
    this.storeService.updateResource(this.selectedResource.id, dto).subscribe({
      next: () => {
        this.loadResources();
        this.cancelEdit();
        this.loading = false;
      },
      error: (err) => {
        this.error = describeHttpError(err, 'Failed to update resource');
        this.loading = false;
      },
    });
  }

  async deleteResource(resource: Resource): Promise<void> {
    const { confirmed } = await this.confirm.confirm({
      level: 'plain',
      title: 'Delete resource',
      body: `Delete "${resource.name}"? It can no longer be booked. This cannot be undone.`,
      confirmLabel: 'Delete resource',
      destructive: true,
    });
    if (!confirmed) return;

    this.loading = true;
    this.error = null;
    this.storeService.deleteResource(resource.id).subscribe({
      next: () => {
        this.loadResources();
        this.loading = false;
      },
      error: (err) => {
        this.error = describeHttpError(err, 'Failed to delete resource');
        this.loading = false;
      },
    });
  }

  private getEmptyForm(): ResourceForm {
    return {
      name: '',
      type: 'room',
      description: '',
      location: '',
      capacity: undefined,
      amenitiesText: '',
      hourlyRate: undefined,
      isActive: true,
      imageUrl: '',
    };
  }

  private parseAmenities(): string[] {
    return this.resourceForm.amenitiesText
      .split(',')
      .map((amenity) => amenity.trim())
      .filter(Boolean);
  }

  private toCreateDto(): CreateResourceDto {
    return {
      name: this.resourceForm.name,
      type: this.resourceForm.type,
      description: this.resourceForm.description,
      location: this.resourceForm.location,
      capacity: this.resourceForm.capacity,
      amenities: this.parseAmenities(),
      hourlyRate: this.resourceForm.hourlyRate,
      isActive: this.resourceForm.isActive,
      imageUrl: this.resourceForm.imageUrl,
    };
  }

  private toUpdateDto(): UpdateResourceDto {
    return {
      name: this.resourceForm.name,
      type: this.resourceForm.type,
      description: this.resourceForm.description,
      location: this.resourceForm.location,
      capacity: this.resourceForm.capacity,
      amenities: this.parseAmenities(),
      hourlyRate: this.resourceForm.hourlyRate,
      isActive: this.resourceForm.isActive,
      imageUrl: this.resourceForm.imageUrl,
    };
  }
}

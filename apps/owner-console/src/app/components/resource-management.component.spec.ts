import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ResourceManagementComponent } from './resource-management.component';
import { StoreService } from '../services/store.service';
import { OwnerConfirmService } from '@optimistic-tanuki/owner-page-ui';
import {
  OwnerConfirmStub,
  createOwnerConfirmStub,
} from './owner-confirm.testing';

describe('ResourceManagementComponent', () => {
  const storeService = {
    getResources: jest.fn(),
    createResource: jest.fn(),
    updateResource: jest.fn(),
    deleteResource: jest.fn(),
  };

  let confirmStub: OwnerConfirmStub;

  beforeEach(async () => {
    jest.clearAllMocks();
    confirmStub = createOwnerConfirmStub();
    storeService.getResources.mockReturnValue(
      of([
        {
          id: 'resource-1',
          name: 'Studio Room',
          type: 'room',
          description: 'Private room',
          location: 'Floor 1',
          capacity: 8,
          amenities: ['wifi', 'whiteboard'],
          hourlyRate: 90,
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 'resource-2',
          name: 'Camera Kit',
          type: 'equipment',
          description: 'Video kit',
          location: 'Storage',
          capacity: 1,
          amenities: ['tripod'],
          hourlyRate: 35,
          isActive: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ])
    );
    storeService.createResource.mockReturnValue(of({ id: 'resource-3' }));
    storeService.updateResource.mockReturnValue(of({ id: 'resource-1' }));
    storeService.deleteResource.mockReturnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [ResourceManagementComponent],
      providers: [
        provideRouter([]),
        { provide: StoreService, useValue: storeService },
        { provide: OwnerConfirmService, useValue: confirmStub },
      ],
    }).compileComponents();
  });

  it('filters resources by active state and type', () => {
    const fixture = TestBed.createComponent(ResourceManagementComponent);
    const component = fixture.componentInstance;

    fixture.detectChanges();
    component.setFilter('room');
    expect(component.filteredResources.map((resource) => resource.id)).toEqual([
      'resource-1',
    ]);

    component.setFilter('inactive');
    expect(component.filteredResources.map((resource) => resource.id)).toEqual([
      'resource-2',
    ]);
  });

  it('creates a resource with parsed amenities', () => {
    const fixture = TestBed.createComponent(ResourceManagementComponent);
    const component = fixture.componentInstance;

    fixture.detectChanges();
    component.startCreate();
    component.resourceForm = {
      name: 'Podcast Booth',
      type: 'room',
      description: 'Quiet booth',
      location: 'Floor 2',
      capacity: 4,
      amenitiesText: 'mic, lights, wifi',
      hourlyRate: 120,
      isActive: true,
      imageUrl: '',
    };

    component.saveResource();

    expect(storeService.createResource).toHaveBeenCalledWith({
      name: 'Podcast Booth',
      type: 'room',
      description: 'Quiet booth',
      location: 'Floor 2',
      capacity: 4,
      amenities: ['mic', 'lights', 'wifi'],
      hourlyRate: 120,
      isActive: true,
      imageUrl: '',
    });
  });

  it('updates an existing resource with parsed amenities', () => {
    const fixture = TestBed.createComponent(ResourceManagementComponent);
    const component = fixture.componentInstance;

    fixture.detectChanges();
    component.startEdit(component.resources[0]);
    component.resourceForm.amenitiesText = 'wifi, whiteboard, monitor';

    component.saveResource();

    expect(storeService.updateResource).toHaveBeenCalledWith('resource-1', {
      name: 'Studio Room',
      type: 'room',
      description: 'Private room',
      location: 'Floor 1',
      capacity: 8,
      amenities: ['wifi', 'whiteboard', 'monitor'],
      hourlyRate: 90,
      isActive: true,
      imageUrl: '',
    });
  });

  it('deletes a resource after a destructive confirmation', async () => {
    const fixture = TestBed.createComponent(ResourceManagementComponent);
    const component = fixture.componentInstance;

    fixture.detectChanges();
    await component.deleteResource(component.resources[0]);

    expect(confirmStub.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ level: 'plain', destructive: true })
    );
    expect(storeService.deleteResource).toHaveBeenCalledWith('resource-1');
  });

  it('does not delete when the confirmation is declined', async () => {
    confirmStub.confirm.mockResolvedValue({ confirmed: false });
    const fixture = TestBed.createComponent(ResourceManagementComponent);
    const component = fixture.componentInstance;

    fixture.detectChanges();
    await component.deleteResource(component.resources[0]);

    expect(storeService.deleteResource).not.toHaveBeenCalled();
  });

  it('reports a delete failure', async () => {
    storeService.deleteResource.mockReturnValue(
      throwError(() => new Error('nope'))
    );
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(ResourceManagementComponent);
    const component = fixture.componentInstance;

    fixture.detectChanges();
    await component.deleteResource(component.resources[0]);

    expect(component.error).toBe('Failed to delete resource: nope');
  });

  it('reports create and update failures without hiding the list', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(ResourceManagementComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    storeService.updateResource.mockReturnValue(
      throwError(() => new Error('bad'))
    );
    component.startEdit(component.resources[0]);
    component.saveResource();
    expect(component.error).toBe('Failed to update resource: bad');

    storeService.createResource.mockReturnValue(
      throwError(() => new Error('worse'))
    );
    component.startCreate();
    component.saveResource();
    expect(component.error).toBe('Failed to create resource: worse');
    expect(component.loadError).toBeNull();
  });

  it('shows a failed load as an error with Retry, not an empty list', () => {
    storeService.getResources.mockReturnValueOnce(
      throwError(() => new Error('boom'))
    );
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(ResourceManagementComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.loadError).toBe(
      'Failed to load resources: boom'
    );
    expect(el.querySelector('ot-owner-state[kind="error"]')).toBeTruthy();
    expect(el.querySelector('ot-owner-state[kind="empty"]')).toBeNull();
    expect(el.querySelector('otui-ag-grid')).toBeNull();

    (el.querySelector('.owner-state__button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.loadError).toBeNull();
    expect(el.querySelector('otui-ag-grid')).toBeTruthy();
  });

  it('renders the page header and narrows by search text', () => {
    const fixture = TestBed.createComponent(ResourceManagementComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(
      fixture.nativeElement.querySelector('ot-owner-page-header h1')
        ?.textContent
    ).toContain('Resources');

    component.onSearch('camera');
    expect(component.filteredResources.map((r) => r.id)).toEqual([
      'resource-2',
    ]);
    component.onSearch('floor 1');
    expect(component.filteredResources.map((r) => r.id)).toEqual([
      'resource-1',
    ]);
    component.clearFilters();
    expect(component.filteredResources).toHaveLength(2);
  });

  it('renders resources through the shared ag-grid table', () => {
    const fixture = TestBed.createComponent(ResourceManagementComponent);

    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('otui-ag-grid')).toBeTruthy();
  });
});

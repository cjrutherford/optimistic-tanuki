import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';

import { AppConfiguration } from '@optimistic-tanuki/app-config-models';
import { OwnerConfirmService } from '@optimistic-tanuki/owner-page-ui';
import {
  OwnerConfirmStub,
  createOwnerConfirmStub,
} from '../owner-confirm.testing';

import { AppConfigService } from '../../services/app-config.service';
import { AppConfigListComponent } from './app-config-list.component';

describe('AppConfigListComponent', () => {
  const getConfigurations = jest.fn();
  const createConfiguration = jest.fn();
  const deleteConfiguration = jest.fn();
  const navigate = jest.fn();
  let confirmStub: OwnerConfirmStub;

  const configuration: AppConfiguration = {
    id: 'cfg-1',
    name: 'Primary Config',
    description: 'Main app configuration',
    domain: 'example.com',
    landingPage: {
      layout: 'single-column',
      sections: [],
    },
    routes: [],
    features: {
      social: { enabled: false },
      tasks: { enabled: false },
      blogging: {
        enabled: false,
        allowComments: false,
        moderateComments: false,
      },
      projectPlanning: {
        enabled: false,
        showGantt: false,
        showKanban: false,
        allowRisks: false,
      },
    },
    theme: {
      mode: 'light',
      personalityId: 'foundation',
      primaryColor: '#112233',
      secondaryColor: '#445566',
      backgroundColor: '#ffffff',
      textColor: '#000000',
      fontFamily: 'Roboto, sans-serif',
      customCss: '',
    },
    active: true,
    release: {
      status: 'changes-pending',
      publishedVersion: 2,
      publishedSnapshot: null,
      previewUrl: 'https://example.com',
      history: [],
    },
  };

  function createComponent() {
    TestBed.configureTestingModule({
      imports: [AppConfigListComponent],
      providers: [
        {
          provide: AppConfigService,
          useValue: {
            getConfigurations,
            createConfiguration,
            deleteConfiguration,
          },
        },
        { provide: OwnerConfirmService, useValue: confirmStub },
        {
          provide: Router,
          useValue: {
            navigate,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(AppConfigListComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance };
  }

  beforeEach(() => {
    jest.clearAllMocks();
    confirmStub = createOwnerConfirmStub({ confirmed: true });
    getConfigurations.mockReturnValue(of([configuration]));
    createConfiguration.mockReturnValue(of({ ...configuration, id: 'cfg-2' }));
    deleteConfiguration.mockReturnValue(of(undefined));
  });

  it('shows an inline success message after duplicating a configuration', () => {
    const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => {});
    const { component } = createComponent();

    component.duplicateConfiguration(configuration);

    expect(createConfiguration).toHaveBeenCalled();
    expect(component.statusMessage).toBe(
      'Configuration duplicated. The new draft is ready in the list.'
    );
    expect(alertSpy).not.toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  it('shows an inline error message instead of alert when duplication fails', () => {
    const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => {});
    createConfiguration.mockReturnValue(
      throwError(() => new Error('Duplicate failed'))
    );
    const { component } = createComponent();

    component.duplicateConfiguration(configuration);

    expect(component.error).toBe(
      'Failed to duplicate configuration: Duplicate failed'
    );
    expect(alertSpy).not.toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  it('describes release status for pending and published configurations', () => {
    const { component } = createComponent();

    expect(component.releaseStatusLabel(configuration)).toBe('Changes Pending');
    expect(
      component.releaseStatusLabel({
        ...configuration,
        release: { ...configuration.release!, status: 'published' },
      })
    ).toBe('Published');
  });

  it('asks for a destructive confirmation and does nothing when declined', async () => {
    confirmStub.confirm.mockResolvedValue({ confirmed: false });
    const { component } = createComponent();

    await component.deleteConfiguration(configuration);

    expect(confirmStub.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ level: 'plain', destructive: true })
    );
    expect(deleteConfiguration).not.toHaveBeenCalled();
  });

  it('deletes once confirmed and reloads the list', async () => {
    const { component } = createComponent();

    await component.deleteConfiguration(configuration);

    expect(deleteConfiguration).toHaveBeenCalledWith('cfg-1');
    expect(component.statusMessage).toContain('was removed');
  });

  it('keeps the list visible and shows an error when a delete fails', async () => {
    deleteConfiguration.mockReturnValue(throwError(() => new Error('nope')));
    const { fixture, component } = createComponent();

    await component.deleteConfiguration(configuration);
    fixture.detectChanges();

    expect(component.error).toBe('Failed to delete configuration: nope');
    expect(fixture.nativeElement.textContent).toContain('Primary Config');
  });

  it('shows an error with Retry, not the empty state, when the load fails', () => {
    getConfigurations.mockReturnValue(throwError(() => new Error('down')));
    const { fixture } = createComponent();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Failed to load configurations: down');
    expect(text).toContain('Retry');
    expect(text).not.toContain('No app configs yet');
  });
});

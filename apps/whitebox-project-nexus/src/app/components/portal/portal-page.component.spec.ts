import { of } from 'rxjs';
import { ProjectNexusApiService } from '../../services/project-nexus-api.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PortalPageComponent } from './portal-page.component';

describe('PortalPageComponent', () => {
  let component: PortalPageComponent;
  let fixture: ComponentFixture<PortalPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PortalPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: ProjectNexusApiService,
          useValue: { projects: () => of([{ name: 'Harbor', id: 'job' }]) },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PortalPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders the project nexus portal without demo content', () => {
    expect(
      fixture.nativeElement.querySelector('.page-title').textContent
    ).toContain('Project Nexus');
    expect(fixture.nativeElement.textContent).not.toContain('demo-project');
  });

  it('opens assigned work without asking for an identifier', () => {
    expect(fixture.nativeElement.textContent).toContain('Harbor');
    expect(fixture.nativeElement.querySelector('input')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('otui-button')).toHaveLength(
      4
    );
  });
});

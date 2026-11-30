import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { RichTextFieldComponent } from '@optimistic-tanuki/social-ui';
import { API_BASE_URL } from '@optimistic-tanuki/ui-models';
import { CreateThreadComponent } from './create-thread.component';
import { CreateThreadDto } from '../models';

describe('CreateThreadComponent', () => {
  let fixture: ComponentFixture<CreateThreadComponent>;
  let component: CreateThreadComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CreateThreadComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'http://localhost:3000' },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CreateThreadComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('uses the rich text field for thread content', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('lib-rich-text-field#content')).not.toBeNull();
    expect(el.querySelector('lib-text-area')).toBeNull();
  });

  it('submits the editor HTML as the thread content', async () => {
    const field = fixture.debugElement.query(
      (d) => d.componentInstance instanceof RichTextFieldComponent
    ).componentInstance as RichTextFieldComponent;
    field.editor.commands.setContent('<p>Hello <strong>world</strong></p>', {
      emitUpdate: true,
    });
    fixture.detectChanges();
    expect(component.content).toContain('<strong>world</strong>');

    component.title = 'T';
    component.selectedTopicId = 'topic-1';
    const created: CreateThreadDto[] = [];
    component.create.subscribe((dto) => created.push(dto));
    component.onSubmit();
    expect(created[0].content).toContain('<strong>world</strong>');
  });
});

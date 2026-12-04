import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { API_BASE_URL } from '@optimistic-tanuki/ui-models';
import { RichTextFieldComponent } from './rich-text-field.component';

@Component({
  standalone: true,
  imports: [FormsModule, RichTextFieldComponent],
  template: `<lib-rich-text-field [(ngModel)]="html" />`,
})
class HostComponent {
  html = '<p>start</p>';
}

describe('RichTextFieldComponent', () => {
  let fixture: ComponentFixture<RichTextFieldComponent>;
  let component: RichTextFieldComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RichTextFieldComponent, HostComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'http://localhost:3000' },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(RichTextFieldComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('writeValue sets editor content without calling onChange', () => {
    const onChange = jest.fn();
    component.registerOnChange(onChange);
    component.writeValue('<p>hello</p>');
    expect(component.editor.getHTML()).toBe('<p>hello</p>');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('initial [value] set before init is the starting content', () => {
    const f = TestBed.createComponent(RichTextFieldComponent);
    f.componentInstance.value = '<p>seed</p>';
    f.detectChanges();
    expect(f.componentInstance.editor.getHTML()).toBe('<p>seed</p>');
  });

  it('emits sanitised HTML on user edits', () => {
    const onChange = jest.fn();
    const emitted: string[] = [];
    component.registerOnChange(onChange);
    component.valueChange.subscribe((v) => emitted.push(v));
    component.editor.commands.setContent('<p>typed <strong>text</strong></p>', {
      emitUpdate: true,
    });
    expect(onChange).toHaveBeenCalledWith('<p>typed <strong>text</strong></p>');
    expect(emitted).toEqual(['<p>typed <strong>text</strong></p>']);
    expect(component.value).toBe('<p>typed <strong>text</strong></p>');
  });

  it('does not echo an external value back as a change', () => {
    const emitted: string[] = [];
    component.valueChange.subscribe((v) => emitted.push(v));
    component.value = '<p>outside</p>';
    expect(emitted).toEqual([]);
    expect(component.editor.getHTML()).toBe('<p>outside</p>');
  });

  it('works with ngModel in both directions', async () => {
    const host = TestBed.createComponent(HostComponent);
    host.detectChanges();
    await host.whenStable();
    const field = host.debugElement.children[0]
      .componentInstance as RichTextFieldComponent;
    expect(field.editor.getHTML()).toBe('<p>start</p>');
    field.editor.commands.setContent('<p>changed</p>', { emitUpdate: true });
    expect(host.componentInstance.html).toBe('<p>changed</p>');
  });

  it('hides the components toolbar action', () => {
    expect(fixture.nativeElement.querySelector('.component-btn')).toBeNull();
  });

  it('shows the placeholder only while empty', () => {
    component.placeholder = 'Write here';
    component.writeValue('');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.placeholder')).not.toBeNull();
    component.writeValue('<p>x</p>');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.placeholder')).toBeNull();
  });

  it('destroys the editor on destroy', () => {
    const editor = component.editor;
    fixture.destroy();
    expect(editor.isDestroyed).toBe(true);
  });
});

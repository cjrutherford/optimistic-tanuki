import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TextInputComponent } from './text-input.component';

describe('TextInputComponent', () => {
  let component: TextInputComponent;
  let fixture: ComponentFixture<TextInputComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TextInputComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TextInputComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('keeps a color swatch and hex entry synchronized when enabled', () => {
    expect(fixture.nativeElement.querySelector('input[type=color]')).toBeNull();
    component.colorPicker = true;
    component.writeValue('#123abc');
    const changed = jest.fn();
    component.registerOnChange(changed);
    fixture.detectChanges();
    const swatch = fixture.nativeElement.querySelector('input[type=color]');
    expect(swatch.value).toBe('#123abc');
    swatch.value = '#557799';
    swatch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(changed).toHaveBeenCalledWith('#557799');
    expect(fixture.nativeElement.querySelector('input[type=text]').value).toBe(
      '#557799'
    );
  });
  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

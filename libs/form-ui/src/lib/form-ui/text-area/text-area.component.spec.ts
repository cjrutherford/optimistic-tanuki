import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TextAreaComponent } from './text-area.component';
import { ReactiveFormsModule } from '@angular/forms';
import { ThemeColors } from '@optimistic-tanuki/theme-lib';

describe('TextAreaComponent', () => {
  let component: TextAreaComponent;
  let fixture: ComponentFixture<TextAreaComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TextAreaComponent, ReactiveFormsModule],
    }).compileComponents();

    fixture = TestBed.createComponent(TextAreaComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
  it('forwards bounded private-input options to the native textarea', () => {
    component.maxlength = 2048;
    component.autocomplete = 'off';
    fixture.detectChanges();
    const textarea = fixture.nativeElement.querySelector('textarea');
    expect(textarea.maxLength).toBe(2048);
    expect(textarea.getAttribute('autocomplete')).toBe('off');
  });

  it('should update value on input', () => {
    const testValue = 'Hello World';
    const inputElement = fixture.nativeElement.querySelector('textarea');
    inputElement.value = testValue;
    inputElement.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(component.value).toBe(testValue);
  });

  it('should emit valueChange event on input', () => {
    const testValue = 'Hello World';
    const emitSpy = jest.spyOn(component.valueChange, 'emit');
    const inputElement = fixture.nativeElement.querySelector('textarea');
    inputElement.value = testValue;
    inputElement.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(emitSpy).toHaveBeenCalledWith(testValue);
  });

  it('should call onChange when value changes', () => {
    const testValue = 'New Value';
    const onChangeSpy = jest.fn();
    component.registerOnChange(onChangeSpy);
    const inputElement = fixture.nativeElement.querySelector('textarea');
    inputElement.value = testValue;
    inputElement.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(onChangeSpy).toHaveBeenCalledWith(testValue);
  });

  it('should write value to the component', () => {
    const testValue = 'Initial Value';
    component.writeValue(testValue);
    fixture.detectChanges();
    expect(component.value).toBe(testValue);
    const inputElement = fixture.nativeElement.querySelector('textarea');
    expect(inputElement.value).toBe(testValue);
  });

  it('should register onChange function', () => {
    const fn = () => {};
    component.registerOnChange(fn);
    expect(component.onChange).toBe(fn);
  });

  it('should register onTouched function', () => {
    const fn = () => {};
    component.registerOnTouched(fn);
    expect(component.onTouched).toBe(fn);
  });

  it('should apply theme colors correctly', () => {
    const mockColors: ThemeColors = {
      background: '#000000',
      foreground: '#ffffff',
      accent: '#ff0000',
      complementary: '#00ff00',
      tertiary: '#0000ff',
      accentShades: [
        ['0', '#ff0000'],
        ['1', '#cc0000'],
      ],
      complementaryShades: [
        ['0', '#00ff00'],
        ['1', '#00cc00'],
        ['2', '#009900'],
      ],
      tertiaryShades: [
        ['0', '#0000ff'],
        ['1', '#0000cc'],
      ],
      accentGradients: {
        dark: 'linear-gradient(to right, red, darkred)',
        light: 'linear-gradient(to right, pink, lightpink)',
        fastCycle: '',
      },
      complementaryGradients: {
        dark: 'linear-gradient(to right, green, darkgreen)',
        light: 'linear-gradient(to right, lightgreen, palegreen)',
        fastCycle: '',
      },
      tertiaryGradients: {
        dark: 'linear-gradient(to right, blue, darkblue)',
        light: 'linear-gradient(to right, lightblue, paleblue)',
        fastCycle: '',
      },
      success: '#00ff00',
      successShades: [
        ['0', '#00ff00'],
        ['1', '#00cc00'],
      ],
      successGradients: {
        dark: 'linear-gradient(to right, green, darkgreen)',
        light: 'linear-gradient(to right, lightgreen, palegreen)',
        fastCycle: '',
      },
      danger: '#ff0000',
      dangerShades: [
        ['0', '#ff0000'],
        ['1', '#cc0000'],
      ],
      dangerGradients: {
        dark: 'linear-gradient(to right, red, darkred)',
        light: 'linear-gradient(to right, pink, lightpink)',
        fastCycle: '',
      },
      warning: '#ffff00',
      warningShades: [
        ['0', '#ffff00'],
        ['1', '#cccc00'],
      ],
      warningGradients: {
        dark: 'linear-gradient(to right, yellow, darkyellow)',
        light: 'linear-gradient(to right, lightyellow, paleyellow)',
        fastCycle: '',
      },
    };

    component.theme = 'dark';
    component.applyTheme(mockColors);
    fixture.detectChanges();

    expect(component.background).toBe(mockColors.background);
    expect(component.foreground).toBe(mockColors.foreground);
    expect(component.accent).toBe(mockColors.accent);
    expect(component.complement).toBe(mockColors.complementary);
    expect(component.borderGradient).toBe(mockColors.accentGradients['dark']);
    expect(component.borderColor).toBe(mockColors.complementaryShades[2][1]);

    component.theme = 'light';
    component.applyTheme(mockColors);
    fixture.detectChanges();
    expect(component.borderGradient).toBe(mockColors.accentGradients['light']);
    expect(component.borderColor).toBe(mockColors.complementaryShades[2][1]);
  });

  it('should set host styles based on theme properties', () => {
    component.background = '#123456';
    component.foreground = '#654321';
    component.accent = '#abcdef';
    component.complement = '#fedcba';
    component.borderColor = '#1a2b3c';
    component.borderGradient = 'linear-gradient(to right, blue, green)';
    component.transitionDuration = '0.5s';
    fixture.detectChanges();

    const hostElement = fixture.nativeElement;
    expect(hostElement.style.getPropertyValue('--local-background')).toBe(
      '#123456'
    );
    expect(hostElement.style.getPropertyValue('--local-foreground')).toBe(
      '#654321'
    );
    expect(hostElement.style.getPropertyValue('--local-accent')).toBe(
      '#abcdef'
    );
    expect(hostElement.style.getPropertyValue('--local-complement')).toBe(
      '#fedcba'
    );
    expect(hostElement.style.getPropertyValue('--local-border-color')).toBe(
      '#1a2b3c'
    );
    expect(
      hostElement.style.getPropertyValue('--local-transition-duration')
    ).toBe('0.5s');
  });
});

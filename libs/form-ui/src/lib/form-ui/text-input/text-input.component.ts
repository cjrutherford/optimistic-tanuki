import {
  Component,
  EventEmitter,
  Input,
  Output,
  forwardRef,
  booleanAttribute,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Themeable, ThemeColors } from '@optimistic-tanuki/theme-lib';

@Component({
  selector: 'lib-text-input',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './text-input.component.html',
  styleUrls: ['./text-input.component.scss'],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => TextInputComponent),
      multi: true,
    },
  ],
  host: {
    // Using standardized local variables with fallbacks
    '[style.--local-background]': 'background',
    '[style.--local-foreground]': 'foreground',
    '[style.--local-accent]': 'accent',
    '[style.--local-complement]': 'complement',
    '[style.--local-border-color]': 'borderColor',
    '[style.--local-transition-duration]': 'transitionDuration',
  },
})
export class TextInputComponent
  extends Themeable
  implements ControlValueAccessor
{
  @Input() type:
    | 'text'
    | 'email'
    | 'password'
    | 'obscured'
    | 'date'
    | 'datetime-local' = 'text';
  @Input() colorPicker = false;
  @Input() name = '';
  @Input() label = '';
  @Input() placeholder = '';
  @Input() maxlength?: number | string;
  @Input() autocomplete = '';
  @Input() labelPosition: 'top' | 'left' | 'right' | 'bottom' = 'top';
  @Input() disabled = false;
  @Input() hasError = false;
  @Input() errorMessage = '';
  @Output() valueChange = new EventEmitter<string>();

  value = '';
  @Input({ transform: booleanAttribute }) required = false;
  @Input() inputId = `text-input-${Math.random().toString(36).substr(2, 9)}`;

  onChange?: (value: string) => void = (value: string) => {
    /*console.log(value);*/
  };
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  onTouched?: (value: string) => void = () => {};

  constructor() {
    super();
  }

  get swatchColor() {
    return /^#[0-9a-f]{6}$/i.test(this.value) ? this.value : '#000000';
  }
  onInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.value = input.value;
    if (this.onChange === undefined) return;
    this.onChange(this.value);
    this.valueChange.emit(this.value);
  }

  override applyTheme(colors: ThemeColors): void {
    // Use standardized color assignments with design tokens
    this.background = `linear-gradient(to bottom, ${colors.background}, ${colors.accent})`;
    this.accent = colors.accent;
    this.foreground = colors.foreground;
    this.borderColor = colors.complementary;
    this.complement = colors.complementary;
    this.transitionDuration = '0.15s'; // Use standardized duration

    // Use numbered shades instead of hardcoded shade access
    if (this.theme === 'dark') {
      this.borderColor = colors.complementaryShades[6][1]; // Darker shade
    } else {
      this.borderColor = colors.complementaryShades[2][1]; // Lighter shade
    }
  }

  writeValue(value: string): void {
    this.value = value || '';
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
}

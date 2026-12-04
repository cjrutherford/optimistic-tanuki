import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnDestroy,
  OnInit,
  Output,
  forwardRef,
  inject,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { TiptapEditorDirective } from 'ngx-tiptap';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { Table } from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import DOMPurify from 'dompurify';
import { ImageUploadService } from '@optimistic-tanuki/compose-lib';
import { RichTextToolbarComponent } from '../compose/components/rich-text-toolbar.component';
import { ResizableImage } from '../compose/extensions/resizable-image.extension';
import type { ImageUploadCallback } from '../compose/compose.component';

let nextId = 0;

/**
 * Rich text field: the compose panel's tiptap editor and toolbar as a
 * reusable form control. Works with ngModel / reactive forms, or with
 * `[value]` and `(valueChange)`. Emitted HTML is DOMPurify-sanitised.
 */
@Component({
  selector: 'lib-rich-text-field',
  standalone: true,
  imports: [TiptapEditorDirective, RichTextToolbarComponent],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => RichTextFieldComponent),
      multi: true,
    },
  ],
  template: `
    <div class="rich-text-field">
      <lib-rich-text-toolbar
        [editor]="editor"
        [showComponents]="false"
        (imageUploadClicked)="onImageUploadClick()"
      ></lib-rich-text-toolbar>
      <input
        type="file"
        hidden
        accept="image/*"
        [id]="fileInputId"
        (change)="onFileSelected($event)"
      />
      <div class="editor-wrap">
        @if (placeholder && isEmpty) {
        <span class="placeholder" aria-hidden="true">{{ placeholder }}</span>
        }
        <tiptap-editor
          [editor]="editor"
          class="tiptap-editor-styles"
          [style.--rich-text-min-height]="minHeight"
        ></tiptap-editor>
      </div>
    </div>
  `,
  styleUrl: './rich-text-field.component.scss',
})
export class RichTextFieldComponent
  implements ControlValueAccessor, OnInit, OnDestroy
{
  @Input() placeholder = '';
  @Input() ariaLabel = '';
  /** Any CSS length, e.g. `160px`. */
  @Input() minHeight?: string;
  @Input() imageUploadCallback?: ImageUploadCallback;

  @Input()
  set value(next: string | null | undefined) {
    this.applyExternal(next ?? '');
  }
  get value(): string {
    return this._value;
  }
  @Output() valueChange = new EventEmitter<string>();

  readonly fileInputId = `rich-text-field-image-${nextId++}`;
  editor!: Editor;
  isEmpty = true;

  private _value = '';
  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly imageUploadService = inject(ImageUploadService);

  ngOnInit(): void {
    this.editor = new Editor({
      extensions: [
        StarterKit,
        ResizableImage,
        Subscript,
        Superscript,
        Underline,
        TextAlign.configure({ types: ['heading', 'paragraph'] }),
        Table.configure({ resizable: true }),
        TableRow,
        TableHeader,
        TableCell,
      ],
      editorProps: {
        attributes: {
          class: 'prosemirror-editor',
          ...(this.ariaLabel ? { 'aria-label': this.ariaLabel } : {}),
        },
      },
      content: this._value,
    });

    this.isEmpty = this.editor.isEmpty;
    this.editor.on('update', () => {
      this.isEmpty = this.editor.isEmpty;
      const html = DOMPurify.sanitize(this.editor.getHTML());
      if (html === this._value) return;
      this._value = html;
      this.onChange(html);
      this.valueChange.emit(html);
    });
    this.editor.on('blur', () => this.onTouched());
  }

  ngOnDestroy(): void {
    this.editor?.destroy();
  }

  writeValue(value: string | null): void {
    this.applyExternal(value ?? '');
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.editor?.setEditable(!disabled);
  }

  /** Updates the editor from outside without emitting a change. */
  private applyExternal(next: string): void {
    if (next === this._value) return;
    this._value = next;
    this.editor?.commands.setContent(next, { emitUpdate: false });
    if (this.editor) this.isEmpty = this.editor.isEmpty;
  }

  onImageUploadClick(): void {
    const input = (this.host.nativeElement as HTMLElement).querySelector(
      `#${this.fileInputId}`
    ) as HTMLInputElement | null;
    input?.click();
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    try {
      this.imageUploadService.assertFileWithinLimit(file);
    } catch (error) {
      console.error('Error uploading image:', error);
      alert('Failed to upload image. Please try again.');
      input.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      if (!dataUrl) return;
      let src = dataUrl;
      if (this.imageUploadCallback) {
        try {
          src = await this.imageUploadCallback(
            dataUrl,
            file.name || `image_${Date.now()}`
          );
        } catch (error) {
          console.error('Failed to upload image:', error);
        }
      }
      this.editor.chain().focus().setImage({ src }).run();
    };
    reader.readAsDataURL(file);
    input.value = '';
  }
}

import {
  Component,
  effect,
  input,
  output,
  signal,
  computed,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ButtonComponent,
  StateMessageComponent,
} from '@optimistic-tanuki/common-ui';
import {
  SelectComponent,
  TextInputComponent,
} from '@optimistic-tanuki/form-ui';
import { CampaignAsset, GenerationRequest, MaterialSurface } from '../types';
import { subjects } from '../services/campaign-art';
import {
  artwork,
  compose,
  paint,
  png,
  printDocument,
} from '../services/campaign-document';

@Component({
  selector: 'app-material-template-preview',
  imports: [
    ButtonComponent,
    StateMessageComponent,
    SelectComponent,
    TextInputComponent,
    FormsModule,
  ],
  template: ` <section class="template-preview" aria-label="Campaign design">
    <figure>
      @if(preview();as src){
      <img
        [src]="src"
        [alt]="asset().label + ' • ' + surface().label + ' preview'"
      />
      }
      <figcaption>
        {{ asset().label }} · {{ surface().label }} ·
        {{ asset().canvas.width }} × {{ asset().canvas.height }} px
      </figcaption>
      <details>
        <summary>Read design text</summary>
        @for(block of surface().textBlocks;track block.id){
        <div [innerHTML]="block.value"></div>
        } @for(slot of surface().imageSlots;track slot.id){<span>{{
          slot.alt
        }}</span
        >}
      </details>
    </figure>
    <div class="tools">
      <h2>Campaign artwork</h2>
      <p>
        Current image ·
        {{
          surface().artProvider ||
            (surface().imageSlots[0]?.imageUrl
              ? 'Linked photo'
              : surface().imageSlots[0]?.imageBase64
              ? 'Saved image'
              : 'Built-in illustration')
        }}
      </p>
      <lib-select
        label="Design"
        [options]="choices()"
        [ngModel]="surface().id"
        (ngModelChange)="choose.emit($event)"
      />
      <lib-select
        label="Illustration"
        [options]="subjects"
        [ngModel]="surface().artSubject || 'auto'"
        (ngModelChange)="illustrate($event)"
      />
      <div class="actions">
        <otui-button
          tone="neutral"
          (action)="illustrate(surface().artSubject || 'auto')"
          >New illustration</otui-button
        >
        <otui-button tone="neutral" (action)="picker.click()"
          >Use a photo</otui-button
        >
        <input
          hidden
          #picker
          type="file"
          accept="image/png,image/jpeg,image/webp"
          (change)="upload(picker)"
        />
      </div>
      @if(imagesEnabled()){
      <lib-select
        label="Image generator"
        [options]="providerOptions()"
        [ngModel]="renderer()"
        (ngModelChange)="selectedProvider.set($event)"
        [disabled]="busy()"
      />
      <otui-button tone="neutral" (action)="suggestPrompt()"
        >Use my brief for the description</otui-button
      >
      <lib-text-input
        label="Describe your image"
        name="artDescription"
        [(ngModel)]="prompt"
        [maxlength]="600"
        placeholder="A turquoise bicycle parked outside a sunny shop"
      />
      <p>
        Generate sends only this description to {{ renderer() }}. It may keep a
        copy. A new image replaces the current one. Allow a minute or two before
        editing this design.
      </p>
      <otui-button
        tone="neutral"
        [disabled]="busy() || !prompt.trim()"
        (action)="generate()"
        >{{ busy() ? 'Drawing the image…' : 'Generate AI image' }}</otui-button
      >
      } @if(error()){<otui-state-message tone="warning" [headline]="error()" />}
      <div class="actions">
        <otui-button
          tone="neutral"
          [disabled]="!preview() || exporting() || busy()"
          (action)="save('pdf')"
          >{{ exporting() ? 'Preparing…' : 'Download PDF' }}</otui-button
        >
        <otui-button
          tone="neutral"
          [disabled]="!preview() || busy()"
          (action)="save('png')"
          >Download PNG</otui-button
        >
        <otui-button
          tone="neutral"
          [disabled]="!preview() || busy()"
          (action)="save('art')"
          >Artwork only</otui-button
        >
      </div>
      <p>
        PDF includes all sides of this design. PNG saves the current side.
        Artwork only saves the picture without text.
      </p>
      @if(asset().type==='brochure'){
      <p>
        Print both sides on US Letter landscape, flip on the short edge and fold
        in thirds. The PDF adds two artwork panels.
      </p>
      }
      <a href="#material-copy">Edit this design’s text</a>
    </div>
  </section>`,
  styles: [
    `
      .template-preview {
        display: grid;
        grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
        align-items: start;
        gap: clamp(1rem, 3vw, 2rem);
        margin: 1.5rem 0;
      }
      figure,
      h2,
      p {
        margin: 0;
      }
      figure {
        min-width: 0;
      }
      img {
        width: 100%;
        display: block;
        height: auto;
        box-shadow: 0 10px 28px #0002;
      }
      figcaption,
      p {
        font-size: 0.9rem;
        line-height: 1.5;
      }
      figcaption,
      summary {
        padding-top: 0.6rem;
      }
      summary {
        cursor: pointer;
      }
      .tools {
        display: grid;
        gap: 1rem;
        min-width: 0;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.55rem;
      }
      @media (max-width: 760px) {
        .template-preview {
          grid-template-columns: minmax(0, 1fr);
        }
      }
    `,
  ],
})
export class MaterialTemplatePreviewComponent {
  readonly asset = input.required<CampaignAsset>();
  readonly surface = input.required<MaterialSurface>();
  readonly request = input<GenerationRequest>();
  readonly designs = input<CampaignAsset[]>([]);
  readonly imagesEnabled = input(false);
  readonly providers = input<string[]>([]);
  readonly selectedProvider = signal('');
  readonly providerOptions = computed(() =>
    this.providers().map((value) => ({ value, label: value }))
  );
  readonly renderer = computed(() =>
    this.providers().includes(this.selectedProvider())
      ? this.selectedProvider()
      : this.providers()[0]
  );
  suggestPrompt() {
    const request = this.request();
    if (!request) return;
    const subject =
      request.offeringKind === 'custom-app'
        ? [request.customApp.category, request.customApp.summary]
        : [this.surface().textBlocks.find((b) => b.role === 'headline')?.value];
    this.prompt = [
      ...subject,
      request.promotion,
      request.location,
      request.brand.visualStyle,
      request.visualDirection,
      'Wide editorial photograph, single clear subject in the center, natural lighting, no lettering or watermarks.',
    ]
      .filter(Boolean)
      .join('. ')
      .slice(0, 600);
  }
  readonly choose = output<string>();
  readonly changeArt = output<MaterialSurface>();
  readonly choices = computed(() =>
    this.designs().flatMap((asset) =>
      asset.surfaces.map((s) => ({
        value: s.id,
        label: asset.label + ' · ' + s.label,
      }))
    )
  );
  readonly subjects = subjects;
  readonly preview = signal('');
  readonly busy = signal(false);
  readonly exporting = signal(false);
  readonly error = signal('');
  prompt = '';
  private picture?: HTMLCanvasElement;
  private page?: HTMLCanvasElement;

  constructor() {
    effect((onCleanup) => {
      const surface = this.surface(),
        asset = this.asset(),
        request = this.request();
      if (
        !request ||
        typeof window === 'undefined' ||
        !window.CanvasRenderingContext2D
      )
        return;
      this.preview.set('');
      this.error.set('');
      let stale = false;
      const timer = setTimeout(async () => {
        try {
          const art = await artwork(request, surface);
          if (stale) return;
          this.picture = art;
          this.page = paint(compose(asset, surface, request, art));
          this.preview.set(this.page.toDataURL('image/png'));
        } catch (e) {
          if (!stale) this.report(e);
        }
      }, 130);
      onCleanup(() => {
        stale = true;
        clearTimeout(timer);
      });
    });
  }
  private report(e: unknown) {
    this.error.set(
      e instanceof Error ? e.message : 'Could not finish the design.'
    );
  }
  illustrate(subject: string) {
    const s = this.surface();
    this.changeArt.emit({
      ...s,
      artProvider: undefined,
      artSubject: subject,
      artVersion: (s.artVersion || 0) + 1,
      imageSlots: s.imageSlots.map((slot) => ({
        ...slot,
        imageUrl: null,
        imageBase64: null,
        status: 'prompt-ready',
      })),
    });
  }
  async upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      await this.install(file, this.surface(), file.name);
    } catch (e) {
      this.report(e);
    }
  }
  async generate() {
    const surface = this.surface(),
      description = this.prompt.trim();
    if (!description || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const response = await fetch('/api/marketing-generator/artwork', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consent: true,
          description,
          provider: this.renderer(),
        }),
        signal: AbortSignal.timeout(190000),
      });
      if (!response.ok)
        throw new Error(
          response.status === 429
            ? 'The renderer is busy. Try again in a minute.'
            : 'That renderer could not finish. Choose another generator or a built-in illustration. Your existing picture is unchanged.'
        );
      const provider = response.headers.get('X-Image-Provider');
      if (provider !== 'Fooocus' && provider !== 'ComfyUI')
        throw new Error('Unexpected renderer response.');
      await this.install(await response.blob(), surface, description, provider);
    } catch (e) {
      this.report(e);
    } finally {
      this.busy.set(false);
    }
  }
  private async install(
    blob: Blob,
    surface: MaterialSurface,
    alt: string,
    provider: 'Fooocus' | 'ComfyUI' | 'Upload' = 'Upload'
  ) {
    if (!/^image\/(jpeg|png|webp)$/.test(blob.type) || blob.size > 12000000)
      throw new Error('Choose a PNG, JPEG or WebP under 12 MB.');
    const image = await createImageBitmap(blob);
    try {
      if (surface !== this.surface())
        throw new Error(
          'The design changed while the image loaded. Choose it again.'
        );
      const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const c = canvas.getContext('2d')!;
      c.fillStyle = 'white';
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.drawImage(image, 0, 0, canvas.width, canvas.height);
      const slot = surface.imageSlots[0] || {
        id: surface.id + '-art',
        prompt: '',
      };
      this.changeArt.emit({
        ...surface,
        artProvider: provider,
        imageSlots: [
          {
            ...slot,
            imageUrl: null,
            imageBase64: canvas.toDataURL('image/jpeg', 0.88),
            alt:
              provider === 'Upload'
                ? ''
                : this.request()?.customApp.name || 'Campaign image',
            prompt: provider === 'Upload' ? '' : alt,
            status: 'complete',
          },
          ...surface.imageSlots.slice(1),
        ],
      });
    } finally {
      image.close();
    }
  }
  async save(kind: 'pdf' | 'png' | 'art') {
    const a = this.asset(),
      s = this.surface(),
      r = this.request();
    if (!r || !this.preview() || !this.page || !this.picture) return;
    this.exporting.set(true);
    this.error.set('');
    try {
      const blob =
        kind === 'pdf'
          ? await printDocument(a, r)
          : await png(kind === 'art' ? this.picture : this.page);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download =
        a.downloadFileName +
        (kind === 'pdf'
          ? '.pdf'
          : '-' + s.type + (kind === 'art' ? '-art' : '') + '.png');
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) {
      this.report(e);
    } finally {
      this.exporting.set(false);
    }
  }
}

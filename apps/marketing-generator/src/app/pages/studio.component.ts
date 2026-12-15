import type { CampaignConcept } from '../types';
import {
  jobsEndpoint,
  type CampaignInput,
  type JobReport,
} from '../services/campaign-job';
import {
  dimensions,
  defaultPlacement,
  contacts,
  mailing,
  panels,
  printFormat,
  sizeOptions,
} from '../services/studio-formats';
import { campaignArchive } from '../services/studio-package';
import { emailContent } from '../services/studio-email';
import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  DestroyRef,
  inject,
  signal,
  computed,
  afterNextRender,
  ChangeDetectorRef,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  ButtonComponent,
  StateMessageComponent,
} from '@optimistic-tanuki/common-ui';
import {
  TextInputComponent,
  TextAreaComponent,
  CheckboxComponent,
  SelectComponent,
} from '@optimistic-tanuki/form-ui';
import { MarketingGeneratorService } from '../services/marketing-generator.service';
import { MarketingEnrichmentApiService } from '../services/marketing-enrichment-api.service';
import { pictureData, requestPicture } from '../services/campaign-image';
import {
  formats,
  issues,
  styles,
  labels,
  blank,
  applyStyle,
  matching,
  draftText,
  extractBrief,
  artPrompt,
  panelTasks,
  missingPanels,
  panelLabel,
  editorialReview,
  socialCaption,
  supportingCopy,
  requestFor,
  Piece,
  Format,
  Project,
  StudioChoices,
  Field,
  Layer,
} from '../services/studio';
import { render, output, Proof } from '../services/studio-render';
import { StudioStore, Brand } from '../services/studio-store';

@Component({
  selector: 'app-studio',
  imports: [
    NgTemplateOutlet,
    FormsModule,
    RouterLink,
    ButtonComponent,
    StateMessageComponent,
    TextInputComponent,
    TextAreaComponent,
    CheckboxComponent,
    SelectComponent,
  ],
  templateUrl: './studio.component.html',
  styleUrl: './studio.component.scss',
})
export class StudioComponent {
  readonly api = inject(MarketingEnrichmentApiService);
  private generator = inject(MarketingGeneratorService);
  private cd = inject(ChangeDetectorRef);
  private store = new StudioStore();
  private epoch = 0;
  private paintId = 0;
  private saves = 0;
  private previewUrl = '';
  insidePreview = '';
  formats = formats;
  readonly artPrompt = artPrompt;
  readonly panelLabel = panelLabel;
  readonly panelTasks = panelTasks;
  readonly missingPanels = missingPanels;
  readonly isArtTask = (task: string) => task !== 'copy';
  pendingLabel(p: Piece) {
    return p.pending.split(' ').map(panelLabel).join(', ');
  }
  generatePanels() {
    if (this.busy || this.p.pending) return;
    const pending = missingPanels(this.p).join(' ');
    if (!pending) return;
    this.patch({ pending });
    void this.run();
  }
  keys = Object.keys(formats) as Format[];
  fields = Object.keys(labels) as Field[];
  labels = labels;
  styles = styles;
  faces = [
    'Design default',
    'Georgia',
    'Arial',
    'Trebuchet MS',
    'monospace',
  ].map((label, i) => ({ label, value: i ? label : '' }));
  pictures = [
    { label: 'Built-in illustration', value: 'illustrate' },
    { label: 'Upload a photo', value: 'upload' },
    { label: 'Typography only', value: 'none' },
  ];
  pictureChoices = computed(() =>
    this.api.imagesEnabled()
      ? [
          ...this.pictures,
          { label: 'Generate a custom picture with AI', value: 'generate' },
        ]
      : this.pictures
  );
  chosen: Format[] = [];
  contacts = contacts;
  mailing = mailing;
  panels = panels;
  contactKeys = Object.keys(contacts) as (keyof typeof contacts)[];
  mailKeys = Object.keys(mailing) as (keyof typeof mailing)[];
  layoutOptions = [
    { label: 'Photo above', value: 'top' },
    { label: 'Photo below', value: 'bottom' },
    { label: 'Text only', value: 'text' },
  ];
  printFormat = printFormat;
  dimensions = dimensions;
  panelKey = 0;
  get visibleFields() {
    return this.fields.filter(
      (k) =>
        !(this.p.format === 'card' && (k === 'body' || k === 'action')) &&
        !(
          this.p.format === 'ad' &&
          [2, 4].includes(this.p.variant) &&
          k === 'body'
        )
    );
  }
  get currentPanel() {
    return panels[this.panelKey];
  }
  private optionMap = new Map(this.keys.map((k) => [k, sizeOptions(k)]));
  get options() {
    return this.optionMap.get(this.p.format)!;
  }
  resize(value: string) {
    this.patch({ variant: Number(value) });
  }
  changeText(k: keyof Piece, value: string) {
    this.patch({ [k]: value });
  }
  get placement() {
    return (
      this.p.panelLayouts[this.currentPanel.key] ||
      defaultPlacement[this.panelKey]
    );
  }
  place(mode: string) {
    this.patch({
      panelLayouts: { ...this.p.panelLayouts, [this.currentPanel.key]: mode },
    });
  }
  useCampaignArt() {
    const panelPhotos = { ...this.p.panelPhotos };
    delete panelPhotos[this.currentPanel.key];
    this.patch({ panelPhotos });
  }
  insideHit(event: MouseEvent) {
    const r = (event.target as HTMLElement).getBoundingClientRect();
    this.panelKey =
      3 + Math.min(2, Math.floor((3 * (event.clientX - r.left)) / r.width));
    this.select('setup');
  }
  selectReady() {
    this.selected = this.project!.pieces.flatMap((v, i) =>
      this.state(v) === 'Ready' ? [i] : []
    );
    this.persist();
  }
  draftThumbs: Partial<Record<Format, string>> = {};
  private draftTimer?: ReturnType<typeof setTimeout>;
  private draftEpoch = 0;
  updateDraft() {
    const id = ++this.draftEpoch;
    clearTimeout(this.draftTimer);
    this.draftTimer = setTimeout(async () => {
      if (!this.project?.draft) return;
      const p = this.p;
      if (!p.brief.trim()) {
        this.draftThumbs = {};
        return;
      }
      for (const format of this.chosen) {
        const piece = {
          ...p,
          ...draftText(p),
          format,
          illustrate: this.picture === 'illustrate',
          photo: this.picture === 'upload' ? p.photo : '',
        };
        const proof = await render(piece, true);
        if (id !== this.draftEpoch) return;
        this.draftThumbs[format] = proof.canvas.toDataURL('image/jpeg', 0.75);
        this.cd.markForCheck();
      }
    }, 240);
  }
  get emailPreview() {
    return emailContent(this.p);
  }
  generating = -1;
  get locked() {
    return (
      !!this.project?.jobKey ||
      (!!this.busy &&
        (this.generating < 0 || this.generating === this.project?.index))
    );
  }
  checks = new Map<Piece, string[]>();
  thumbs = new Map<Piece, string>();
  private checkEpoch = 0;
  problems(v: Piece) {
    return this.checks.get(v) ?? issues(v);
  }
  state(v: Piece) {
    return v.pending
      ? 'Waiting for ' + this.pendingLabel(v)
      : this.problems(v).length
      ? 'Needs review'
      : this.checks.has(v)
      ? 'Ready'
      : 'Checking layout';
  }
  get canZip() {
    return (
      !!this.selected.length &&
      this.selected.every(
        (i) =>
          this.project?.pieces[i] &&
          this.state(this.project.pieces[i]) === 'Ready'
      )
    );
  }
  private checkingTimer?: ReturnType<typeof setTimeout>;
  scheduleChecks() {
    this.checkEpoch++;
    clearTimeout(this.checkingTimer);
    this.checkingTimer = setTimeout(() => {
      if (this.project && !this.project.draft) void this.checkAll();
    }, 160);
  }
  miniature(canvas: HTMLCanvasElement) {
    const thumb = document.createElement('canvas');
    thumb.width = 150;
    thumb.height = Math.round((150 * canvas.height) / canvas.width);
    thumb.getContext('2d')!.drawImage(canvas, 0, 0, thumb.width, thumb.height);
    return thumb.toDataURL('image/jpeg', 0.75);
  }
  async checkAll() {
    const ticket = ++this.checkEpoch;
    const pieces = this.project!.pieces;
    for (const old of this.checks.keys())
      if (!pieces.includes(old)) {
        this.checks.delete(old);
        this.thumbs.delete(old);
      }
    for (const piece of pieces) {
      if (this.checks.has(piece)) continue;
      if (piece === this.p && this.proof) {
        this.checks.set(piece, this.proof.errors);
        this.thumbs.set(piece, this.miniature(this.proof.canvas));
        continue;
      }
      try {
        const proof = await render(piece);
        if (ticket !== this.checkEpoch) return;
        this.checks.set(piece, proof.errors);
        this.thumbs.set(piece, this.miniature(proof.canvas));
      } catch {
        if (ticket !== this.checkEpoch) return;
        this.checks.set(piece, ['Replace unreadable artwork.']);
      }
      this.cd.markForCheck();
    }
  }
  choose(k: Format, selected: boolean) {
    this.chosen = selected
      ? [...new Set([...this.chosen, k])]
      : this.chosen.filter((x) => x !== k);
    this.persist();
    if (this.project?.draft && this.chosen.length) {
      const first = this.p;
      this.project = {
        ...this.project,
        index: 0,
        pieces: this.chosen.map((format) => ({ ...first, format })),
      };
      void this.save();
      this.updateDraft();
    }
  }
  resolveProblem(message: string) {
    const label = message.toLowerCase();
    if (label.includes('contrast')) {
      this.select('brand');
      return;
    }
    if (
      label.includes('qr code') ||
      (this.p.format === 'card' && /contact|phone|website/.test(label))
    ) {
      this.select('setup');
      return;
    }
    if (this.p.format === 'brochure') {
      const idx = panels.findIndex((v) =>
        label.includes(v.label.toLowerCase())
      );
      this.panelKey =
        idx >= 0
          ? idx
          : !this.p.insideLeft
          ? 3
          : !this.p.insideCenter
          ? 4
          : !this.p.insideRight
          ? 5
          : 1;
    }
    const field = this.fields.find((k) =>
      label.includes(labels[k].toLowerCase())
    );
    this.select(
      field ??
        (label.includes('link') && this.p.format !== 'email'
          ? 'action'
          : 'setup')
    );
  }
  setup(index: number) {
    if (this.suggesting) return;
    this.switchTo(index);
    const problem = this.problems(this.p)[0];
    if (problem) this.resolveProblem(problem);
    else this.select('setup');
  }
  async panelPhoto(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.busy) return;
    const key = this.currentPanel.key;
    this.busy = 'Preparing panel image…';
    try {
      const src = await pictureData(file);
      this.patch({
        panelPhotos: { ...this.p.panelPhotos, [key]: src },
        panelLayouts: { ...this.p.panelLayouts, [key]: 'top' },
      });
    } catch {
      this.error = 'Choose a readable JPEG, PNG or WebP under 12 MB.';
    } finally {
      this.busy = '';
      this.cd.markForCheck();
    }
  }
  get ready() {
    return this.proof && !this.proof.errors.length && !this.p.pending;
  }
  colors = ['paper', 'ink', 'accent'] as const;
  edit(k: Field, v: string) {
    this.patch({ [k]: v });
  }
  color(k: string, v: string) {
    if (/^#[0-9a-f]{6}$/i.test(v)) this.patch({ [k]: v });
  }
  crop(x: number, y: number, z: number) {
    const clamp = (n: number) => Math.max(0, Math.min(1, n));
    this.patch({
      x: clamp(this.p.x + x),
      y: clamp(this.p.y + y),
      zoom: Math.min(4, Math.max(1, this.p.zoom + z)),
    });
  }
  project?: Project;
  get p() {
    return this.project!.pieces[this.project!.index];
  }
  recent: Project[] = [];
  brands: Brand[] = [];
  examples: Partial<Record<Format, string>> = {};
  past: Project[] = [];
  future: Project[] = [];
  panel: StudioChoices['panel'] = 'headline';
  private readonly activeKey = 'signal-foundry.studio.active.v1';
  restoring = true;
  confirming = false;
  localWarning = '';
  private clock?: ReturnType<typeof setInterval>;
  elapsed = 0;
  job = 0;
  jobCount = 0;
  get readyCount() {
    return (
      this.project?.pieces.filter((v) => this.state(v) === 'Ready').length ?? 0
    );
  }
  get reviewNotes() {
    return (
      this.project?.pieces.flatMap((piece) =>
        editorialReview(piece, this.project!.pieces).map(
          (message) => formats[piece.format].label + ' · ' + message
        )
      ) ?? []
    );
  }
  get canApprove() {
    return (
      !!this.project &&
      !this.project.draft &&
      !this.project.jobKey &&
      !this.busy &&
      !this.exporting &&
      this.saved === 'Saved in this browser' &&
      this.readyCount === this.project.pieces.length
    );
  }
  private choices(): StudioChoices {
    const { chosen, write, picture, selected, panel, panelKey, zoom } = this;
    return {
      chosen,
      write,
      picture,
      selected,
      panel,
      panelKey,
      zoom,
      reviewImages: this.reviewImages,
    };
  }
  // Keep media and campaign content in IndexedDB. Only small UI choices need synchronous writes.
  persist() {
    if (this.project?.approvedAt) return;
    try {
      localStorage.setItem(
        this.activeKey,
        JSON.stringify(
          this.project
            ? { id: this.project.id, ...this.choices() }
            : { chosen: this.chosen }
        )
      );
      this.localWarning = '';
    } catch {
      this.localWarning =
        'Automatic reopening is unavailable. Check browser storage permissions.';
    }
  }
  private restore() {
    try {
      const raw = localStorage.getItem(this.activeKey);
      if (!raw) return;
      const view = JSON.parse(raw);
      if (
        !Array.isArray(view?.chosen) ||
        !view.chosen.every((v: Format) => this.keys.includes(v))
      )
        throw Error();
      if (!view.id) {
        this.chosen = view.chosen;
        return;
      }
      const project = this.recent.find((r) => r.id === view.id);
      if (!project || project.approvedAt) return;
      this.open(project, view);
      this.notice = project.jobKey
        ? 'Reopening your background campaign.'
        : project.pieces.some((v) => v.pending) || project.pending
        ? 'Campaign restored. Generation paused. Choose a pending piece to retry or keep its current version.'
        : '';
    } catch {
      this.localWarning =
        'Could not restore the last selection. Check Recent designs.';
    }
  }
  private clearActive() {
    try {
      localStorage.removeItem(this.activeKey);
      this.localWarning = '';
    } catch {
      this.localWarning =
        'Could not clear the saved selection. Check browser storage permissions.';
    }
  }
  reset() {
    this.clearActive();
    this.home();
    this.notice = 'Selections reset. Saved designs are still available below.';
  }
  async approve() {
    if (!this.canApprove || !this.project) return;
    const row = { ...this.project, approvedAt: Date.now(), choices: undefined };
    this.busy = 'Saving approval…';
    try {
      await this.store.put('projects', row.id, row);
      this.clearActive();
      this.home();
      this.notice = 'Campaign approved and saved in Recent designs.';
    } catch {
      this.error = 'Approval could not be saved. Your campaign is still open.';
    } finally {
      this.busy = '';
      this.cd.markForCheck();
    }
  }
  private toolCache = new Map<string, { label: string; value: string }[]>();
  get mobileTools() {
    const key = this.visibleFields.join(',');
    const cached = this.toolCache.get(key);
    if (cached) return cached;
    const options = this.toolOptions();
    this.toolCache.set(key, options);
    return options;
  }
  private toolOptions() {
    return [
      { label: 'Asset setup', value: 'setup' },
      ...this.visibleFields.map((value) => ({ value, label: labels[value] })),
      { label: 'Picture', value: 'photo' },
      { label: 'Layout & type', value: 'design' },
      { label: 'Brand kit', value: 'brand' },
      { label: 'Creative brief', value: 'brief' },
      { label: 'Matching pieces', value: 'match' },
      { label: 'Download', value: 'download' },
    ];
  }
  private pieceOptions: { value: string; label: string }[] = [];
  get mobilePieces() {
    const next = this.project!.pieces.map((v, i) => ({
      label:
        i +
        1 +
        ' · ' +
        formats[v.format].label +
        ' · ' +
        (i === this.generating ? 'Generating' : this.state(v)),
      value: String(i),
    }));
    if (
      this.pieceOptions.length !== next.length ||
      next.some((v, i) => v.label !== this.pieceOptions[i].label)
    )
      this.pieceOptions = next;
    return this.pieceOptions;
  }
  get missing() {
    return [
      !this.chosen.length && 'a format',
      !this.p.name.trim() && 'a name',
      !this.p.brief.trim() && 'an offer',
      !this.p.action.trim() && 'a next step',
      this.picture === 'upload' && !this.p.photo && 'a photo',
    ]
      .filter(Boolean)
      .join(', ');
  }
  write = false;
  picture = 'illustrate';
  exporting = false;
  busy = '';
  error = '';
  notice = '';
  storage = '';
  saved = '';
  preview = '';
  proof?: Proof;
  suggestion?: Partial<Piece>;
  zoom = false;
  selected: number[] = [];
  newFact = '';
  oldFact = '';
  readonly status = signal('');
  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearInterval(this.clock);
      this.epoch++;
      clearTimeout(this.draftTimer);
      clearTimeout(this.checkingTimer);
      this.checkEpoch++;
      this.draftEpoch++;
      this.paintId++;
      if (this.repaint) cancelAnimationFrame(this.repaint);
      URL.revokeObjectURL(this.previewUrl);
    });
    afterNextRender(() => {
      this.api.checkAvailability();
      void this.load(true);
      void this.samples();
    });
  }
  async load(initial = false) {
    try {
      this.recent = (await this.store.list('projects')).sort(
        (a, b) => b.updated - a.updated
      );
      if (initial) this.restore();
      this.brands = await this.store.list('brands');
    } catch {
      this.storage =
        'Browser storage unavailable. Download before leaving this page.';
    }
    this.restoring = false;
    this.cd.markForCheck();
  }
  async samples() {
    const titles = [
      'The slow coffee club',
      'Ride together',
      'A day outside',
      'Field Notes',
      'Find your trail',
      'Night market',
      'A new season',
    ];
    for (const [i, k] of this.keys.entries()) {
      const p = {
        ...blank(k),
        ...applyStyle([0, 2, 6, 4, 8, 9, 1][i]),
        name: [
          'Dawn Coffee',
          'West End Bikes',
          'Cedar Park',
          'Lee Morgan',
          'North Park',
          'Arts District',
          'Oak Studio',
        ][i],
        headline: titles[i],
        body: [
          'Fresh roasts and a quiet corner every Sunday.',
          'Saturday bicycle rides for all levels.',
          'Join the park cleanup this Saturday.',
          'Book designer and illustrator',
          'Explore the park on foot.',
          'Local makers and live music.',
          'Explore our handmade collection.',
        ][i],
        action: [
          'Visit the café',
          'Meet at 9 am',
          'Bring your gloves',
          'hello@example.org',
          'Join the walk',
          'Friday at 7 pm',
          'Explore the collection',
        ][i],
      };
      p.insideLeft = 'Walk by the river.';
      p.insideRight = 'Discover the forest.';
      p.brief = p.name + ' ' + p.body;
      this.examples[k] = (await render(p, true)).canvas.toDataURL();
      this.cd.markForCheck();
    }
  }
  start(format: Format) {
    const list = Array.from(new Set([...this.chosen, format]));
    this.open({
      id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
      updated: Date.now(),
      draft: true,
      pieces: list.map(blank),
      index: 0,
      pending: '',
    });
  }
  open(project: Project, view = project.choices) {
    this.confirming = false;
    this.cancel();
    this.draftThumbs = {};
    this.project = {
      ...project,
      pieces: project.pieces.map((v) => ({ ...blank(v.format), ...v })),
    };
    if (project.pending) this.p.pending = project.pending;
    this.project.pending = '';
    this.chosen = this.project.pieces.map((p) => p.format);
    this.past = [];
    this.future = [];
    this.error = this.notice = '';
    this.saved = this.recent.some((r) => r.id === project.id)
      ? 'Saved in this browser'
      : '';
    this.reviewImages = view?.reviewImages === true;
    this.write = false;
    this.picture = this.p.photo
      ? 'upload'
      : this.p.illustrate
      ? 'illustrate'
      : 'none';
    this.panel = 'headline';
    this.suggestion = undefined;
    this.selected = [];
    this.oldFact = this.newFact = '';
    this.zoom = false;
    this.panelKey = 0;
    if (view) {
      if (project.draft && Array.isArray(view.chosen))
        this.chosen = view.chosen;
      this.write = view.write === true;
      if (['generate', 'upload', 'none', 'illustrate'].includes(view.picture))
        this.picture = view.picture;
      if (Array.isArray(view.selected))
        this.selected = view.selected.filter(
          (i) => Number.isInteger(i) && !!project.pieces[i]
        );
      if (this.mobileTools.some((t) => t.value === view.panel))
        this.panel = view.panel;
      if (Number.isInteger(view.panelKey) && panels[view.panelKey])
        this.panelKey = view.panelKey;
      this.zoom = view.zoom === true;
    }
    if (!this.saved) void this.save();
    else this.persist();
    if (project.draft) this.updateDraft();
    if (!project.draft) {
      this.redraw();
      this.scheduleChecks();
    }
    if (project.jobKey) this.reconnect();
    window.scrollTo(0, 0);
  }
  home() {
    this.confirming = false;
    this.saves++;
    window.scrollTo(0, 0);
    this.cancel();
    this.project = undefined;
    this.chosen = [];
    this.checkEpoch++;
    this.checks.clear();
    this.thumbs.clear();
    this.error = this.notice = '';
    this.paintId++;
    this.preview = '';
    this.proof = undefined;
    void this.load();
  }
  async save() {
    if (!this.project) return;
    const row = (this.project = {
      ...this.project,
      approvedAt: undefined,
      choices: this.choices(),
      updated: Date.now(),
    });
    this.persist();
    const id = ++this.saves;
    this.saved = 'Saving…';
    try {
      await this.store.put('projects', row.id, row);
      if (id === this.saves) {
        this.saved = 'Saved in this browser';
        this.storage = '';
        this.recent = [row, ...this.recent.filter((r) => r.id !== row.id)];
      }
    } catch {
      if (id !== this.saves) return;
      this.saved = 'Unsaved';
      this.storage =
        'Could not save this change. Download your work before leaving.';
    }
    this.cd.markForCheck();
  }
  remember() {
    this.past = [...this.past.slice(-29), this.project!];
    this.future = [];
  }
  patch(change: Partial<Piece>, history = true) {
    if (history && !this.project!.draft) this.remember();
    const row = this.project!;
    const next = { ...this.p, ...change };
    if (
      next.format === 'social' &&
      !next.customCaption &&
      change.caption === undefined &&
      ['headline', 'body', 'action', 'link'].some((k) => k in change)
    ) {
      change.caption = [next.headline, next.body, next.action, next.link]
        .filter(Boolean)
        .join('\n');
    }
    if (
      this.p.pending &&
      change.pending === undefined &&
      (change.panelPhotos || change.panelLayouts)
    ) {
      change.pending = this.p.pending
        .split(' ')
        .filter(
          (k) =>
            !panelTasks.some(
              (key) =>
                key === k &&
                (change.panelPhotos?.[key] ||
                  change.panelLayouts?.[key] === 'text')
            )
        )
        .join(' ');
    }
    if (this.p.pending && change.pending === undefined) {
      const overrides = [
        'headline',
        'body',
        'caption',
        'insideLeft',
        'insideCenter',
        'insideRight',
      ].some((k) => k in change)
        ? 'copy'
        : 'photo' in change
        ? 'picture'
        : '';
      change.pending = this.p.pending
        .split(' ')
        .filter((k) => k !== overrides)
        .join(' ');
    }
    this.project = {
      ...this.project!,
      pieces: row.pieces.map((v, i) =>
        i === row.index ? { ...v, ...change } : v
      ),
    };
    this.suggestion = undefined;
    this.notice = this.error = '';
    this.commit();
  }
  commit() {
    void this.save();
    if (!this.project!.draft) {
      this.redraw();
      this.scheduleChecks();
    } else this.updateDraft();
  }
  travel(undo: boolean) {
    const stack = undo ? this.past : this.future;
    if (!stack.length) return;
    (undo ? this.future : this.past).push(this.project!);
    this.project = stack.pop()!;
    this.suggestion = undefined;
    this.selected = [];
    this.commit();
  }
  private repaint = 0;
  redraw() {
    this.proof = undefined;
    this.paintId++;
    cancelAnimationFrame(this.repaint);
    this.repaint = requestAnimationFrame(() => void this.drawCurrent());
  }
  private async drawCurrent() {
    if (!this.project) return;
    const ticket = ++this.paintId,
      p = this.p;
    this.proof = undefined;
    try {
      const proof = await render(p);
      if (ticket !== this.paintId) return;
      const url = URL.createObjectURL(
        await new Promise<Blob>((resolve, reject) =>
          proof.canvas.toBlob((b) => (b ? resolve(b) : reject()), 'image/png')
        )
      );
      if (ticket !== this.paintId) {
        URL.revokeObjectURL(url);
        return;
      }
      URL.revokeObjectURL(this.previewUrl);
      this.insidePreview = proof.inside?.toDataURL('image/jpeg', 0.9) || '';
      this.preview = this.previewUrl = url;
      this.proof = proof;
      this.checks.set(p, proof.errors);
      this.thumbs.set(p, this.miniature(proof.canvas));
    } catch {
      if (ticket === this.paintId) {
        this.preview = '';
        this.error =
          'Unable to draw this page. Replace the picture or undo the last change.';
      }
    }
    this.cd.markForCheck();
  }
  hit(e: MouseEvent) {
    if (!this.proof) return;
    const r = (e.target as HTMLElement).getBoundingClientRect();
    if (this.p.format === 'brochure') {
      this.panelKey = Math.min(
        2,
        Math.floor((3 * (e.clientX - r.left)) / r.width)
      );
      this.select('setup');
      return;
    }
    const x = (e.clientX - r.left) / r.width,
      y = (e.clientY - r.top) / r.height;
    for (const [key, [l, t, w, h]] of Object.entries(this.proof.areas))
      if (x >= l && x <= l + w && y >= t && y <= t + h)
        this.select(key as Layer);
  }
  select(key: typeof this.panel) {
    if (this.locked) return;
    this.panel = key;
    this.persist();
    this.suggestion = undefined;
    this.notice = '';
    if (window.innerWidth < 850)
      requestAnimationFrame(() =>
        document
          .getElementById('inspector')
          ?.scrollIntoView({ block: 'nearest' })
      );
  }
  get field() {
    return this.fields.find((k) => this.panel === k);
  }
  get facts() {
    const { name, action, link } = extractBrief(this.p.brief);
    return {
      name: this.p.name.trim() ? '' : name,
      action: this.p.action.trim() ? '' : action,
      link: this.p.link.trim() || this.p.action.trim() ? '' : link,
    };
  }
  useFacts() {
    const { name, action, link } = this.facts;
    this.patch({
      ...(name ? { name } : {}),
      ...(action ? { action } : {}),
      ...(link ? { link } : {}),
    });
  }
  get canCreate() {
    return !!(
      !this.missing &&
      (!this.write || this.api.enabled()) &&
      (this.picture !== 'generate' || this.api.imagesEnabled())
    );
  }
  async upload(el: HTMLInputElement, logo = false) {
    if (this.busy) return;
    const file = el.files?.[0];
    el.value = '';
    if (!file) return;
    const ticket = ++this.epoch;
    this.busy = 'Preparing image…';
    try {
      const src = await pictureData(file);
      if (ticket !== this.epoch) return;
      if (logo) this.patch({ logo: src });
      else {
        this.picture = 'upload';
        this.patch({
          photo: src,
          source: 'Uploaded photo',
          zoom: 1,
          x: 0.5,
          y: 0.5,
        });
      }
    } catch {
      this.error = 'Choose a readable PNG, JPEG or WebP under 12 MB.';
    } finally {
      if (ticket === this.epoch) this.busy = '';
      this.cd.markForCheck();
    }
  }
  async saveBrand() {
    const { name, style, paper, ink, accent, logo, font, action, link } =
      this.p;
    try {
      await this.store.put('brands', name, {
        name,
        style,
        paper,
        ink,
        accent,
        logo,
        font,
        action,
        link,
      });
      await this.load();
      this.notice = 'Brand saved in this browser.';
    } catch {
      this.error = 'Unable to save the brand in this browser.';
    }
    this.cd.markForCheck();
  }
  theme(i: number) {
    this.patch(applyStyle(i));
  }
  create() {
    if (!this.canCreate) return;
    const p = this.p;
    const pending = [
      this.write ? 'copy' : '',
      this.picture === 'generate' ? 'picture' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const draft = {
      ...p,
      ...draftText(p),
      illustrate: this.picture === 'illustrate',
      photo: this.picture === 'upload' ? p.photo : '',
      source: this.picture === 'upload' ? p.source : '',
    };
    const pieces = this.chosen.map((format) => {
      const v = matching(draft, format);
      v.pending = [
        pending,
        ...(this.picture === 'generate' ? missingPanels(v) : []),
      ]
        .filter(Boolean)
        .join(' ');
      if (format === 'brochure') {
        v.back = [v.name, v.address, v.phone, v.email, v.website || v.link]
          .filter(Boolean)
          .join('\n');
        v.insideCenter = v.insideCenter || v.brief;
      }
      if (format === 'email') v.preheader = v.preheader || v.body.slice(0, 120);
      return v;
    });
    this.project = {
      ...this.project!,
      pieces,
      index: 0,
      draft: false,
      pending: '',
    };
    this.panel = ['flyer', 'poster'].includes(this.p.format)
      ? 'headline'
      : 'setup';
    this.commit();
    window.scrollTo(0, 0);
    if (pending) {
      if (this.api.campaignQueue()) void this.background();
      else void this.run(undefined, false, true);
    }
  }
  reviewImages = false;
  private async queuedInput(pieces: Piece[]): Promise<CampaignInput> {
    const input: CampaignInput = {
      consent: true,
      reviewImages: this.reviewImages && this.api.visionReview(),
      pieces: [],
    };
    for (const p of pieces) {
      const pending = p.pending.split(' ');
      if (!p.pending) continue;
      const item: CampaignInput['pieces'][number] = {
        format: p.format,
        images: [],
      };
      if (pending.includes('copy')) {
        const request = requestFor(p);
        request.customApp.category = formats[p.format].label;
        const [concept] = await this.generator.generateConcepts(request);
        item.copy = { request, concept };
      }
      for (const slot of ['picture', ...panelTasks] as const) {
        if (pending.includes(slot))
          item.images.push({
            slot,
            prompt: artPrompt(p, slot === 'picture' ? undefined : slot),
            literal: !!p.prompt.trim() && !p.miniatureSeries,
          });
      }
      input.pieces.push(item);
    }
    return input;
  }
  private async background(resume = false) {
    const ticket = ++this.epoch;
    const project = this.project!;
    const key =
      project.jobKey ||
      Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
        n.toString(16).padStart(2, '0')
      ).join('');
    const headers = { 'X-Campaign-Key': key };
    this.error = this.notice = '';
    this.busy = resume ? 'Reconnecting to campaign…' : 'Saving campaign…';
    this.status.set(this.busy);
    this.elapsed = 0;
    this.clock = setInterval(() => {
      this.elapsed++;
      this.cd.markForCheck();
    }, 1000);
    try {
      if (!resume) {
        this.project = { ...project, jobKey: key, review: undefined };
        await this.save();
        if (ticket !== this.epoch) return;
        if (this.saved !== 'Saved in this browser') throw new Error('storage');
        const input = await this.queuedInput(project.pieces);
        if (ticket !== this.epoch) return;
        const response = await fetch(jobsEndpoint, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
          signal: AbortSignal.timeout(30000),
        });
        if (!response.ok) throw new Error('submit');
      }
      let report: JobReport;
      for (;;) {
        if (ticket !== this.epoch) return;
        const response = await fetch(jobsEndpoint, {
          headers,
          signal: AbortSignal.timeout(20000),
        });
        if (response.status === 404) throw new Error('expired');
        if (!response.ok) throw new Error('offline');
        report = await response.json();
        if (ticket !== this.epoch) return;
        if (report.finished) break;
        if (report.direction)
          this.project = {
            ...this.project!,
            review: {
              direction: report.direction,
              notes: report.notes,
              images: [],
            },
          };
        this.busy = report.status;
        this.status.set(this.busy);
        this.cd.markForCheck();
        await new Promise((resolve) => setTimeout(resolve, 2500));
      }
      this.busy = 'Saving reviewed pieces…';
      const pieces = this.project!.pieces.slice();
      const notes = [...report.notes];
      for (const [index, result] of report.results.entries()) {
        if (ticket !== this.epoch) return;
        const i = pieces.findIndex((p) => p.format === result.format);
        const p = pieces[i];
        if (!p || !p.pending.split(' ').includes(result.task)) continue;
        let change: Partial<Piece>;
        if (result.task === 'copy') {
          if (!result.copy) continue;
          try {
            change = this.copyFields(p, result.copy, false);
          } catch {
            notes.push(p.format + ' · Check missing copy.');
            continue;
          }
        } else {
          const image = await fetch(jobsEndpoint + '?image=' + index, {
            headers,
            signal: AbortSignal.timeout(60000),
          });
          if (!image.ok) throw Error('offline');
          const src = await pictureData(await image.blob());
          const slot = result.task;
          change =
            slot === 'picture'
              ? {
                  photo: src,
                  source: result.provider,
                  illustrate: false,
                  x: 0.5,
                  y: 0.5,
                  zoom: 1,
                }
              : {
                  panelPhotos: { ...p.panelPhotos, [slot]: src },
                  panelLayouts: {
                    ...p.panelLayouts,
                    [slot]:
                      p.panelLayouts[slot] ||
                      (slot === 'insideCenter' ? 'bottom' : 'top'),
                  },
                };
        }
        pieces[i] = {
          ...p,
          ...change,
          pending: p.pending
            .split(' ')
            .filter((k) => k !== result.task)
            .join(' '),
        };
      }
      if (ticket !== this.epoch) return;
      this.project = {
        ...this.project!,
        jobKey: undefined,
        pieces,
        review: {
          direction: report.direction,
          notes,
          images: report.results
            .filter((r) => r.provider)
            .map((r) => ({ format: r.format, task: r.task, prompt: r.prompt })),
        },
      };
      this.past = [];
      this.future = [];
      await this.save();
      if (ticket !== this.epoch) return;
      if (this.saved === 'Saved in this browser') void this.releaseJob(key);
      else {
        this.project = { ...this.project!, jobKey: key };
        this.error =
          'Results could not be saved. Free browser storage and reconnect before the job expires.';
        return;
      }
      this.redraw();
      this.scheduleChecks();
      this.notice = pieces.some((p) => p.pending)
        ? 'Some steps failed. Retry unfinished pieces or keep the current version.'
        : 'Generation complete. Review copy, images and claims before approving.';
    } catch (error) {
      if (ticket !== this.epoch) return;
      const reason = error instanceof Error ? error.message : '';
      if (['storage', 'expired', 'submit'].includes(reason)) {
        this.project = { ...this.project!, jobKey: undefined };
        await this.save();
        this.error =
          reason === 'storage'
            ? 'Unable to save the campaign. Check browser storage before retrying.'
            : 'Job unavailable. Retry unfinished work from the saved brief.';
      } else
        this.error =
          'Connection lost. Your campaign may still be running. Reconnect to retrieve results.';
    } finally {
      if (ticket === this.epoch) {
        this.cancel();
        this.cd.markForCheck();
      }
    }
  }
  reconnect() {
    if (!this.busy && this.project?.jobKey) void this.background(true);
  }
  private async releaseJob(key: string) {
    try {
      await fetch(jobsEndpoint, {
        method: 'DELETE',
        headers: { 'X-Campaign-Key': key },
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      // The server expires unreachable jobs automatically.
    }
  }
  cancelJob() {
    if (this.project?.jobKey) {
      const key = this.project.jobKey;
      this.cancel();
      this.project = { ...this.project, jobKey: undefined };
      this.commit();
      void this.releaseJob(key);
      this.notice =
        'Stopped waiting. Work already sent to a provider may still finish.';
      return;
    }
  }
  stopWaiting() {
    this.cancel();
    if (this.project?.jobKey) {
      this.notice =
        'The server is still working. Reconnect here or reopen this campaign within 24 hours.';
      return;
    }
    this.notice =
      'Stopped waiting. The service may still finish. Retry unfinished work or keep the current version.';
  }
  cancel() {
    clearInterval(this.clock);
    this.job = 0;
    this.suggesting = false;
    this.generating = -1;
    this.epoch++;
    this.busy = '';
    this.status.set('');
  }
  async copy(p: Piece, short = false) {
    const req = requestFor(p);
    req.customApp.category = formats[p.format].label;
    if (short && this.field) {
      req.promotion =
        'Shorten the ' +
        this.field +
        ' below while preserving its facts. ' +
        p[this.field];
    }
    const result = await this.api.generateConcepts(
      req,
      await this.generator.generateConcepts(req),
      true
    );
    if (!result.generationApplied) throw new WriterError(result.copyIssue);
    return this.copyFields(p, result.concepts[0], short);
  }
  private copyFields(p: Piece, c: CampaignConcept, short: boolean) {
    const blocks = c.channelOutputs[0]?.blocks || [];
    const read = (role: string) => blocks.find((b) => b.role === role)?.value;
    const headline = read('subject') || read('hook') || c.headline;
    const body =
      p.format === 'email'
        ? supportingCopy(read('supporting') || '', p.action, headline)
        : c.materialOutputs[0]?.surfaces[0]?.textBlocks.find(
            (b) => b.role === 'body'
          )?.value;
    if (!body) throw Error();
    if (
      short &&
      ((this.field === 'headline' && headline.length >= p.headline.length) ||
        (this.field === 'body' && body.length >= p.body.length))
    )
      throw Error();
    return {
      headline,
      body,
      written: true,
      ...(c.brochureCopy
        ? {
            insideLeft: p.insideLeft || c.brochureCopy.insideLeft,
            insideRight: p.insideRight || c.brochureCopy.insideRight,
            insideCenter:
              (this.panel === 'brief' && this.suggesting) ||
              p.insideCenter === p.brief
                ? c.brochureCopy.insideCenter
                : p.insideCenter,
          }
        : {}),
      ...(p.format === 'social'
        ? {
            caption: socialCaption(read('caption') || body, p.action, p.link),
          }
        : {}),
    };
  }
  private readonly requestStarts: number[] = [];
  private suggesting = false;
  async run(single?: 'copy' | 'picture', short = false, all = false) {
    if (this.busy) return;
    this.suggesting = !!single;
    const ticket = ++this.epoch,
      active = this.project!.index;
    const targets = all ? this.project!.pieces.map((_, i) => i) : [active];
    this.error = this.notice = '';
    this.suggestion = undefined;
    const failed: string[] = [];
    // Keep the shared GPU on one model for each phase of a campaign.
    this.job = 0;
    this.jobCount = single
      ? 1
      : targets.reduce(
          (n, i) =>
            n +
            this.project!.pieces[i].pending.split(' ').filter(Boolean).length,
          0
        );
    const starts = this.requestStarts;
    for (const task of single ? [single] : ['copy', 'picture', ...panelTasks]) {
      for (const index of targets) {
        if (
          !single &&
          !this.project!.pieces[index].pending.split(' ').includes(task)
        )
          continue;
        // Leave headroom for the server's rolling six-start window.
        while (starts.length && starts[0] <= Date.now() - 61000) starts.shift();
        if (starts.length >= 6) {
          const wait = starts[0] + 61000 - Date.now();
          if (wait > 0) {
            this.generating = index;
            this.busy = 'Waiting for the next generation slot…';
            this.status.set(this.busy);
            this.cd.markForCheck();
            await new Promise((resolve) => setTimeout(resolve, wait));
            if (ticket !== this.epoch) return;
          }
        }
        const piece = this.project!.pieces[index];
        if (!single && !piece.pending.split(' ').includes(task)) continue;
        if (starts.length >= 6) starts.shift();
        starts.push(Date.now());
        this.job++;
        const began = Date.now();
        this.elapsed = 0;
        this.clock = setInterval(() => {
          this.elapsed = Math.floor((Date.now() - began) / 1000);
          this.cd.markForCheck();
        }, 1000);
        this.generating = index;
        const panel = panelTasks.find((k) => k === task);
        const label =
          formats[piece.format].label +
          (panel ? ' · ' + panelLabel(panel) : '');
        this.busy =
          label +
          (task === 'copy' ? ' · Writing copy…' : ' · Creating artwork…');
        this.status.set(this.busy);
        this.cd.markForCheck();
        try {
          let result: Partial<Piece>;
          if (task === 'copy') result = await this.copy(piece, short);
          else {
            const art = await requestPicture(
              artPrompt(piece, panel),
              this.api.imageProviders()[0] || 'Fooocus',
              async (seconds) => {
                if (ticket !== this.epoch) return false;
                const progress = this.busy;
                this.busy =
                  label +
                  ' · Renderer busy. Retrying in ' +
                  seconds +
                  ' seconds…';
                this.cd.markForCheck();
                await new Promise((resolve) =>
                  setTimeout(resolve, seconds * 1000)
                );
                if (ticket !== this.epoch) return false;
                this.busy = progress;
                this.elapsed = 0;
                this.cd.markForCheck();
                return true;
              }
            );
            result = panel
              ? {
                  panelPhotos: { ...piece.panelPhotos, [panel]: art.src },
                  panelLayouts: {
                    ...piece.panelLayouts,
                    [panel]:
                      piece.panelLayouts[panel] ||
                      (panel === 'insideCenter' ? 'bottom' : 'top'),
                  },
                }
              : {
                  photo: art.src,
                  source: art.provider,
                  zoom: 1,
                  x: 0.5,
                  y: 0.5,
                };
          }
          if (ticket !== this.epoch) return;
          if (single) {
            const field = this.field;
            this.suggestion =
              task === 'copy' && field
                ? { [field]: result[field], written: true }
                : result;
          } else {
            const row = this.project!;
            const next = {
              ...row.pieces[index],
              ...result,
              pending: piece.pending
                .split(' ')
                .filter((k) => k !== task)
                .join(' '),
            };
            this.project = {
              ...row,
              pieces: row.pieces.map((v, i) => (index === i ? next : v)),
            };
            // Undo of another piece must keep completed work on this one.
            for (const stack of [this.past, this.future])
              for (const snapshot of stack) {
                if (snapshot.pieces[index] === piece)
                  snapshot.pieces = snapshot.pieces.map((v, i) =>
                    i === index ? next : v
                  );
              }
            this.commit();
          }
        } catch (error) {
          if (ticket !== this.epoch) return;
          failed.push(
            label +
              (panel ? ' image' : ' ' + task) +
              (error instanceof WriterError && error.message
                ? ' (' + error.message + ')'
                : '')
          );
        } finally {
          if (ticket === this.epoch) clearInterval(this.clock);
        }
      }
    }
    if (ticket !== this.epoch) return;
    this.job = 0;
    this.busy = '';
    this.suggesting = false;
    this.generating = -1;
    this.status.set('');
    if (failed.length)
      this.error =
        'Could not finish ' +
        failed.join(', ') +
        '. Retry the affected piece or keep your edits.';
    else if (!single)
      this.notice = 'Review the generated words and crops before downloading.';
    this.cd.markForCheck();
  }
  dismiss() {
    this.patch({ pending: '' });
  }
  add(format: Format) {
    if (this.busy) {
      this.error = 'Finish or dismiss the pending work first.';
      return;
    }
    this.remember();
    const row = this.project!;
    this.project = {
      ...row,
      pieces: [...row.pieces, matching(this.p, format)],
      index: row.pieces.length,
      pending: '',
    };
    this.select('headline');
    this.commit();
    this.notice =
      'Matching piece created. Review its wording and crop for this format.';
  }
  switchTo(index: number) {
    if (
      this.busy &&
      (this.suggesting || !this.status() || this.generating === -1)
    )
      return;
    if (this.suggestion) this.suggestion = undefined;
    this.panelKey = 0;
    this.project = { ...this.project!, index };
    this.panel = this.visibleFields.includes('headline') ? 'headline' : 'setup';
    this.preview = '';
    this.insidePreview = '';
    if (this.project.approvedAt) {
      this.redraw();
      this.scheduleChecks();
    } else this.commit();
  }
  toggle(i: number, on: boolean) {
    this.selected = on
      ? [...new Set([...this.selected, i])]
      : this.selected.filter((n) => n !== i);
    this.persist();
  }
  replace() {
    if (!this.oldFact.trim() || !this.newFact.trim()) return;
    this.remember();
    this.project = {
      ...this.project!,
      pieces: this.project!.pieces.map((v, i) => {
        if (!this.selected.includes(i)) return v;
        const next = { ...v };
        for (const k of [
          ...this.fields,
          'back',
          'insideCenter',
          'preheader',
          'footer',
          'eventDate',
          'venue',
          'phone',
          'email',
          'address',
          'contact',
          'role',
          'website',
          'link',
          'brief',
          'caption',
          'insideLeft',
          'insideRight',
        ] as const)
          next[k] = v[k].split(this.oldFact).join(this.newFact);
        return next;
      }),
    };
    this.commit();
    this.notice = 'Selected pieces updated. Review each before export.';
  }
  async download(
    kind: 'pdf' | 'png' | 'eml' | 'txt' | 'zip' | 'html',
    side?: 'front' | 'back'
  ) {
    if (this.exporting || (kind === 'zip' ? !this.canZip : !this.ready)) return;
    this.exporting = true;
    this.error = '';
    try {
      const blob =
        kind === 'zip'
          ? await campaignArchive(this.project!.pieces, [...this.selected])
          : await output(this.p, this.proof!, kind, side);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download =
        (this.p.name.replace(/[^a-z0-9]+/gi, '-') || 'design') +
        '-' +
        (kind === 'zip'
          ? 'campaign'
          : this.p.format + (side ? '-' + side : '')) +
        '.' +
        kind;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      this.notice =
        'Download prepared. Open the file to check the finished piece.';
    } catch (e) {
      this.error =
        'Download failed. ' +
        (e instanceof Error ? e.message : 'Review each selected design.');
    } finally {
      this.exporting = false;
      this.cd.markForCheck();
    }
  }
}

class WriterError extends Error {}

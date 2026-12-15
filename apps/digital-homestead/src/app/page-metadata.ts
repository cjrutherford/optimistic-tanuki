import { DOCUMENT } from '@angular/common';
import {
  inject,
  Injectable,
  InjectionToken,
  makeStateKey,
  TransferState,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import type { BlogPostDto } from '@optimistic-tanuki/ui-models';

export const PUBLIC_ORIGIN = new InjectionToken<string>(
  'Digital Grange public URL'
);
const originKey = makeStateKey<string>('grangeOrigin');
function publicOrigin(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      url.pathname === '/' &&
      !url.search &&
      !url.hash
      ? url.origin
      : '';
  } catch {
    return '';
  }
}

@Injectable({ providedIn: 'root' })
export class PageMetadata {
  private readonly doc = inject(DOCUMENT);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly state = inject(TransferState);
  private readonly origin = publicOrigin(
    inject(PUBLIC_ORIGIN, { optional: true }) ?? this.state.get(originKey, '')
  );
  constructor() {
    this.state.set(originKey, this.origin);
  }
  update(path: string, post?: BlogPostDto) {
    const article = post?.isDraft === false ? post : null;
    const visible = !!article || path === '/' || path === '/blog';
    const title = article
      ? article.title + ' | Digital Grange'
      : path === '/blog'
      ? 'Articles | Digital Grange'
      : 'Digital Grange';
    const description =
      article?.content
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 160) ||
      'Practical articles and public discussions about keeping control of your files, tools and digital life.';
    this.title.setTitle(title);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({
      name: 'robots',
      content: visible ? 'index,follow' : 'noindex,nofollow',
    });
    for (const [key, content] of Object.entries({
      title,
      description,
      type: article ? 'article' : 'website',
    })) {
      this.meta.updateTag({ property: 'og:' + key, content });
    }
    this.doc.head.querySelector('link[rel="canonical"]')?.remove();
    this.meta.removeTag('property="og:url"');
    this.meta.removeTag('property="og:image"');
    if (!this.origin || !visible) return;
    const link = this.doc.createElement('link');
    link.rel = 'canonical';
    link.href =
      this.origin +
      (article ? '/blog/' + encodeURIComponent(article.id) : path);
    this.doc.head.appendChild(link);
    this.meta.addTag({ property: 'og:url', content: link.href });
    this.meta.addTag({
      property: 'og:image',
      content: this.origin + '/assets/digital-grange.png',
    });
  }
}

import { Pipe, PipeTransform } from '@angular/core';
import { Marked } from 'marked';

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      }[character]!)
  );

const markdown = new Marked({ gfm: true, breaks: true });
markdown.use({
  renderer: {
    html({ text }) {
      return escapeHtml(text);
    },
    link({ href, title, tokens }) {
      const label = this.parser.parseInline(tokens);
      if (!/^(https?:\/\/|mailto:)/i.test(href)) return label;
      return `<a href="${escapeHtml(href)}"${
        title ? ` title="${escapeHtml(title)}"` : ''
      } rel="noopener noreferrer">${label}</a>`;
    },
    image({ text }) {
      return escapeHtml(text);
    },
  },
});

/** Returns ordinary HTML strings; Angular's innerHTML sanitizer remains enabled. */
@Pipe({ name: 'assistantMarkdown', standalone: true, pure: true })
export class AssistantMarkdownPipe implements PipeTransform {
  transform(value: string): string {
    return markdown.parse(value, { async: false });
  }
}

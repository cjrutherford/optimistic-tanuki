import { AssistantMarkdownPipe } from './assistant-markdown.pipe';

describe('assistant Markdown', () => {
  const render = (text: string) => new AssistantMarkdownPipe().transform(text);

  it('renders emphasis, lists, fenced code, tables and links', () => {
    const html = render(
      '**Start small** and *keep going*.\n\n- First step\n- Second step\n\n```html\n<button>Watered</button>\n```\n\n| Task | State |\n| --- | --- |\n| Water | Done |\n\n[Guide](https://example.com/guide)'
    );
    expect(html).toContain('<strong>Start small</strong>');
    expect(html).toContain('<em>keep going</em>');
    expect(html).toContain('<ul>');
    expect(html).toContain('<pre><code');
    expect(html).toContain('&lt;button&gt;Watered&lt;/button&gt;');
    expect(html).toContain('<table>');
    expect(html).toContain('href="https://example.com/guide"');
  });

  it('escapes raw HTML, disables executable URLs and avoids remote image loading', () => {
    const html = render(
      '<img src=x onerror="alert(1)">\n\n<script>alert(1)</script>\n\n[bad](javascript:alert%281%29)\n\n![tracking](https://example.com/pixel.png)'
    );
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('href="javascript:');
    expect(html).toContain('&lt;img');
    expect(html).toContain('tracking');
  });

  it('renders a growing partial response without throwing', () => {
    expect(render('**First')).toContain('First');
    expect(render('**First step**')).toContain('<strong>First step</strong>');
  });
});

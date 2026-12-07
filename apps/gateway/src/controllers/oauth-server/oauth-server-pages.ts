const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (c) =>
    c === '&'
      ? '&amp;'
      : c === '<'
      ? '&lt;'
      : c === '>'
      ? '&gt;'
      : c === '"'
      ? '&quot;'
      : '&#39;'
  );

const STYLE = `
:root{color-scheme:light dark;font-family:system-ui,sans-serif}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:Canvas;color:CanvasText}
main{width:min(24rem,100% - 2rem);padding:1.5rem 0}
h1{font-size:1.4rem;margin:0 0 .25rem}
p{margin:.25rem 0 1rem;opacity:.8}
label{display:block;margin:.75rem 0 .25rem;font-weight:600}
input{width:100%;box-sizing:border-box;padding:.6rem;font-size:1rem}
button{margin-top:1rem;width:100%;padding:.7rem;font-size:1rem;cursor:pointer}
.err{padding:.6rem;border:1px solid currentColor;margin:.5rem 0}
`;

const shell = (title: string, body: string): string =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8">` +
  `<meta name="viewport" content="width=device-width,initial-scale=1">` +
  `<meta name="referrer" content="no-referrer">` +
  `<title>${escapeHtml(title)}</title><style>${STYLE}</style></head>` +
  `<body><main>${body}</main></body></html>`;

export const loginPage = (opts: {
  action: string;
  csrf: string;
  error?: string;
  email?: string;
}): string =>
  shell(
    'Sign in to Optimistic Tanuki',
    `<h1>Sign in</h1><p>Continue to Statocyst with your Optimistic Tanuki account.</p>` +
      (opts.error
        ? `<div class="err" role="alert">${escapeHtml(opts.error)}</div>`
        : '') +
      `<form method="post" action="${escapeHtml(opts.action)}">` +
      `<input type="hidden" name="csrf" value="${escapeHtml(opts.csrf)}">` +
      `<input type="hidden" name="step" value="password">` +
      `<label for="email">Email</label>` +
      `<input id="email" name="email" type="email" autocomplete="username" required value="${escapeHtml(
        opts.email ?? ''
      )}">` +
      `<label for="password">Password</label>` +
      `<input id="password" name="password" type="password" autocomplete="current-password" required>` +
      `<button type="submit">Sign in</button></form>`
  );

export const mfaPage = (opts: {
  action: string;
  csrf: string;
  ticket: string;
  error?: string;
}): string =>
  shell(
    'Two-factor code',
    `<h1>Two-factor code</h1><p>Enter the 6-digit code from your authenticator app.</p>` +
      (opts.error
        ? `<div class="err" role="alert">${escapeHtml(opts.error)}</div>`
        : '') +
      `<form method="post" action="${escapeHtml(opts.action)}">` +
      `<input type="hidden" name="csrf" value="${escapeHtml(opts.csrf)}">` +
      `<input type="hidden" name="step" value="mfa">` +
      `<input type="hidden" name="ticket" value="${escapeHtml(opts.ticket)}">` +
      `<label for="code">Code</label>` +
      `<input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required>` +
      `<button type="submit">Verify</button></form>`
  );

export const errorPage = (message: string): string =>
  shell(
    'Cannot continue',
    `<h1>Cannot continue</h1><div class="err" role="alert">${escapeHtml(
      message
    )}</div>`
  );

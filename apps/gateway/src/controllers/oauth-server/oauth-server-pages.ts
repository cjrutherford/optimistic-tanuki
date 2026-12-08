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

/*
 * Brand tokens come from OT's client-interface theme: the soft-touch
 * personality (libs/theme-models personalities.ts: Fraunces headings, Mulish
 * body, pill buttons, 1.5px borders, warm paper surface) with the default
 * primary #3f51b5 (DEFAULT_PRIMARY_COLOR). Light/dark colors are the values
 * generateThemeResponsiveColors yields for that pair. The CSP forbids web
 * fonts, so the families fall back to their declared system stacks.
 */
const STYLE = `
:root{color-scheme:light dark;--bg:#f6f6f9;--fg:#111113;--surface:#f4f0ec;--muted:#505158;--border:#c1c6e2;--primary:#3f51b5;--on-primary:#fff;--accent:#3f51b5;--danger:#b3261e;--shadow:0 10px 30px rgba(60,40,20,.14);--font-body:"Mulish",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--font-heading:"Fraunces",Georgia,serif}
@media (prefers-color-scheme:dark){:root{--bg:#0e1019;--fg:#f9f9fa;--surface:#100c08;--muted:#9fa2b0;--border:#1b2459;--primary:#3f51b5;--accent:#8f9bdc;--danger:#ff8a80;--shadow:0 10px 30px rgba(0,0,0,.5)}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font-family:var(--font-body);line-height:1.6;-webkit-font-smoothing:antialiased}
main{width:min(26rem,100% - 2rem);margin:2rem 0;padding:2rem 1.75rem;background:var(--surface);border:1.5px solid var(--border);border-radius:1.25rem;box-shadow:var(--shadow)}
.brand{display:flex;align-items:center;gap:.65rem;margin:0 0 1.5rem;font-family:var(--font-heading);font-weight:600;font-size:1.1rem}
.brand svg{width:2.25rem;height:2.25rem;flex:none}
h1{font-family:var(--font-heading);font-weight:600;font-size:1.6rem;line-height:1.25;margin:0 0 .35rem}
p{margin:.25rem 0 1rem;color:var(--muted)}
label{display:block;margin:1rem 0 .3rem;font-weight:700;font-size:.95rem}
input{width:100%;padding:.7rem .9rem;font:inherit;color:var(--fg);background:var(--bg);border:1.5px solid var(--border);border-radius:.75rem}
input:focus-visible,button:focus-visible,a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
button{margin-top:1.25rem;width:100%;padding:.75rem 1rem;font:inherit;font-weight:700;color:var(--on-primary);background:var(--primary);border:1.5px solid var(--primary);border-radius:999px;cursor:pointer}
button:hover{filter:brightness(1.08)}
button+button{margin-top:.6rem;color:var(--fg);background:transparent;border-color:var(--border)}
a{color:var(--accent);font-weight:700}
.alt{margin:1.5rem 0 0;padding-top:1.25rem;border-top:1.5px solid var(--border);text-align:center;font-size:.95rem}
.err{padding:.7rem .9rem;margin:.75rem 0;color:var(--danger);border:1.5px solid var(--danger);border-radius:.75rem}
@media (max-width:30rem){main{padding:1.5rem 1.25rem}}
`;

/** Tanuki mark from client-interface/public/assets/tanuki.svg, inlined (the CSP blocks images). */
const LOGO =
  '<svg viewBox="0 0 200 200" role="img" aria-label="Optimistic Tanuki" xmlns="http://www.w3.org/2000/svg">' +
  '<circle cx="100" cy="100" r="100" fill="#8B4513"/><circle cx="60" cy="80" r="20" fill="#fff"/><circle cx="140" cy="80" r="20" fill="#fff"/>' +
  '<circle cx="60" cy="80" r="10" fill="#000"/><circle cx="140" cy="80" r="10" fill="#000"/>' +
  '<ellipse cx="100" cy="130" rx="50" ry="30" fill="#fff"/><ellipse cx="100" cy="130" rx="30" ry="20" fill="#8B4513"/>' +
  '<circle cx="100" cy="150" r="10" fill="#000"/><path d="M50 160 Q100 180 150 160" stroke="#000" stroke-width="5" fill="none"/></svg>';

const shell = (title: string, body: string): string =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8">` +
  `<meta name="viewport" content="width=device-width,initial-scale=1">` +
  `<meta name="referrer" content="same-origin">` +
  `<title>${escapeHtml(title)}</title><style>${STYLE}</style></head>` +
  `<body><main><div class="brand">${LOGO}<span>Optimistic Tanuki</span></div>${body}</main></body></html>`;

export const loginPage = (opts: {
  action: string;
  csrf: string;
  error?: string;
  email?: string;
  subject?: string;
  /** Same-origin link to OT's registration page, carrying a return to this flow. */
  registerHref?: string;
}): string =>
  shell(
    'Sign in to Optimistic Tanuki',
    `<h1>Sign in</h1><p>Sign in with your Optimistic Tanuki account to ${escapeHtml(
      opts.subject ?? 'continue to Statocyst'
    )}.</p>` +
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
      `<button type="submit">Sign in</button></form>` +
      (opts.registerHref
        ? `<p class="alt">New to Optimistic Tanuki? <a href="${escapeHtml(
            opts.registerHref
          )}">Create an account</a></p>`
        : '')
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

const errorBox = (error?: string): string =>
  error ? `<div class="err" role="alert">${escapeHtml(error)}</div>` : '';

export const deviceEntryPage = (opts: {
  action: string;
  csrf: string;
  error?: string;
}): string =>
  shell(
    'Enter your device code',
    `<h1>Enter your code</h1><p>Type the code shown on your device.</p>` +
      errorBox(opts.error) +
      `<form method="post" action="${escapeHtml(opts.action)}">` +
      `<input type="hidden" name="csrf" value="${escapeHtml(opts.csrf)}">` +
      `<label for="user_code">Code</label>` +
      `<input id="user_code" name="user_code" autocomplete="off" autocapitalize="characters" maxlength="9" required placeholder="ABCD-EFGH">` +
      `<button type="submit">Continue</button></form>`
  );

export const deviceConfirmPage = (opts: {
  action: string;
  csrf: string;
  userCode: string;
  clientName: string;
}): string =>
  shell(
    'Approve device',
    `<h1>Approve Jellyfin server &#39;${escapeHtml(
      opts.clientName
    )}&#39;?</h1>` +
      `<p>Only approve if you started this on your own device and the code is ` +
      `<strong>${escapeHtml(
        opts.userCode
      )}</strong>. Approving links it to your account.</p>` +
      `<form method="post" action="${escapeHtml(opts.action)}">` +
      `<input type="hidden" name="csrf" value="${escapeHtml(opts.csrf)}">` +
      `<input type="hidden" name="user_code" value="${escapeHtml(
        opts.userCode
      )}">` +
      `<button type="submit" name="decision" value="approve">Approve</button>` +
      `<button type="submit" name="decision" value="deny">Deny</button></form>`
  );

export const deviceResultPage = (opts: { approved: boolean }): string =>
  shell(
    opts.approved ? 'Device approved' : 'Device denied',
    opts.approved
      ? `<h1>Approved</h1><p>You can return to your device now.</p>`
      : `<h1>Denied</h1><p>The device was not linked to your account.</p>`
  );

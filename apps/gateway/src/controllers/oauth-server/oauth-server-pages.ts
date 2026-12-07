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
  subject?: string;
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

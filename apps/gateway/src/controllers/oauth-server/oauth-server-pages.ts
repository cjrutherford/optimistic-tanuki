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

/**
 * Layout for the hosted pages. It references theme variables only: the values
 * (colors, fonts, radii, shadows) are generated per OAuth client from the
 * personality system in theme-models and prepended as a `:root` block. The CSP
 * forbids web fonts, so the font stacks fall back to their declared families.
 */
const LAYOUT = `
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--background);color:var(--foreground);font-family:var(--font-body,system-ui,sans-serif);line-height:1.6;-webkit-font-smoothing:antialiased}
main{width:min(26rem,100% - 2rem);margin:2rem 0;padding:var(--personality-card-padding,2rem);background:var(--surface);border:var(--personality-border-width,1px) var(--personality-border-style,solid) var(--border);border-radius:var(--personality-card-radius,var(--border-radius-xl));box-shadow:var(--personality-card-shadow,var(--shadow-lg))}
.brand{display:flex;align-items:center;gap:var(--spacing-sm);margin:0 0 var(--spacing-lg);font-family:var(--font-heading,var(--font-body));font-weight:var(--personality-font-weight,600);font-size:1.1rem}
.brand svg{width:2.25rem;height:2.25rem;flex:none}
h1{font-family:var(--font-heading,var(--font-body));font-size:1.6rem;line-height:1.25;margin:0 0 var(--spacing-xs)}
p{margin:var(--spacing-xs) 0 var(--spacing-md);color:var(--foreground-secondary)}
label{display:block;margin:var(--spacing-md) 0 var(--spacing-xs);font-weight:700;font-size:.95rem;text-transform:var(--personality-label-text-transform,none);letter-spacing:var(--personality-label-letter-spacing,normal)}
input{width:100%;padding:var(--spacing-sm) var(--spacing-md);font:inherit;color:var(--foreground);background:var(--background);border:var(--personality-input-border-width,1px) solid var(--border);border-radius:var(--personality-input-radius,var(--border-radius-md))}
input:focus-visible,button:focus-visible,a:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
button{margin-top:var(--spacing-lg);width:100%;padding:var(--spacing-sm) var(--spacing-md);font:inherit;font-weight:var(--personality-button-font-weight,700);text-transform:var(--personality-button-text-transform,none);color:var(--primary-foreground);background:var(--primary);border:var(--personality-border-width,1px) solid var(--primary);border-radius:var(--personality-button-radius,var(--border-radius-full));cursor:pointer;transition:var(--personality-transition,none)}
button:hover{filter:brightness(1.08)}
button+button{margin-top:var(--spacing-sm);color:var(--foreground);background:transparent;border-color:var(--border)}
a{color:var(--primary-text,var(--primary));font-weight:700}
.alt{margin:var(--spacing-lg) 0 0;padding-top:var(--spacing-md);border-top:1px solid var(--border);text-align:center;font-size:.95rem}
.err{padding:var(--spacing-sm) var(--spacing-md);margin:var(--spacing-sm) 0;color:var(--danger-text,var(--danger));border:1px solid var(--danger);border-radius:var(--personality-input-radius,var(--border-radius-md))}
@media (max-width:30rem){main{padding:var(--spacing-lg) var(--spacing-md)}}
`;

/** Brand mark: the brand's initial on its primary color (the CSP blocks images). */
const mark = (brand: string): string =>
  `<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">` +
  `<circle cx="20" cy="20" r="20" fill="var(--primary)"/>` +
  `<text x="20" y="27" text-anchor="middle" font-size="22" font-weight="700" fill="var(--primary-foreground)" font-family="var(--font-heading,sans-serif)">${escapeHtml(
    brand.charAt(0)
  )}</text></svg>`;

/** Resolved per OAuth client by the controller (see theme-models renderOAuthClientTheme). */
export interface PageTheme {
  brand: string;
  css: string;
}

const shell = (theme: PageTheme, title: string, body: string): string =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8">` +
  `<meta name="viewport" content="width=device-width,initial-scale=1">` +
  `<meta name="referrer" content="same-origin">` +
  `<title>${escapeHtml(title)}</title><style>${
    theme.css
  }${LAYOUT}</style></head>` +
  `<body><main><div class="brand">${mark(theme.brand)}<span>${escapeHtml(
    theme.brand
  )}</span></div>${body}</main></body></html>`;

export const loginPage = (opts: {
  theme: PageTheme;
  action: string;
  csrf: string;
  error?: string;
  email?: string;
  subject?: string;
}): string =>
  shell(
    opts.theme,
    `Sign in to ${opts.theme.brand}`,
    `<h1>Sign in</h1><p>Sign in with your Optimistic Tanuki account to ${escapeHtml(
      opts.subject ??
        (opts.theme.brand === 'Optimistic Tanuki'
          ? 'continue'
          : `continue to ${opts.theme.brand}`)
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
  theme: PageTheme;
  action: string;
  csrf: string;
  ticket: string;
  error?: string;
}): string =>
  shell(
    opts.theme,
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

export const errorPage = (theme: PageTheme, message: string): string =>
  shell(
    theme,
    'Cannot continue',
    `<h1>Cannot continue</h1><div class="err" role="alert">${escapeHtml(
      message
    )}</div>`
  );

const errorBox = (error?: string): string =>
  error ? `<div class="err" role="alert">${escapeHtml(error)}</div>` : '';

export const deviceEntryPage = (opts: {
  theme: PageTheme;
  action: string;
  csrf: string;
  error?: string;
}): string =>
  shell(
    opts.theme,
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
  theme: PageTheme;
  action: string;
  csrf: string;
  userCode: string;
  clientName: string;
}): string =>
  shell(
    opts.theme,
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

export const deviceResultPage = (opts: {
  theme: PageTheme;
  approved: boolean;
}): string =>
  shell(
    opts.theme,
    opts.approved ? 'Device approved' : 'Device denied',
    opts.approved
      ? `<h1>Approved</h1><p>You can return to your device now.</p>`
      : `<h1>Denied</h1><p>The device was not linked to your account.</p>`
  );

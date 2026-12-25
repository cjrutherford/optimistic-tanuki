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
main{min-width:0;overflow-wrap:anywhere;width:min(26rem,100% - 2rem);margin:2rem 0;padding:var(--personality-card-padding,2rem);background:var(--surface);border:var(--personality-border-width,1px) var(--personality-border-style,solid) var(--border);border-radius:var(--personality-card-radius,var(--border-radius-xl));box-shadow:var(--personality-card-shadow,var(--shadow-lg))}
.brand{display:flex;align-items:center;gap:var(--spacing-sm);margin:0 0 var(--spacing-lg);font-family:var(--font-heading,var(--font-body));font-weight:var(--personality-font-weight,600);font-size:1.1rem}
.brand svg,.brand img{width:2.25rem;height:2.25rem;flex:none}
.brand img{border-radius:22%}
h1{font-family:var(--font-heading,var(--font-body));font-size:1.6rem;line-height:1.25;margin:0 0 var(--spacing-xs)}
p{margin:var(--spacing-xs) 0 var(--spacing-md);color:var(--foreground-secondary)}
label{display:block;margin:var(--spacing-md) 0 var(--spacing-xs);font-weight:700;font-size:.95rem;text-transform:var(--personality-label-text-transform,none);letter-spacing:var(--personality-label-letter-spacing,normal)}
input,select{min-width:0;max-width:100%;width:100%;padding:var(--spacing-sm) var(--spacing-md);font:inherit;color:var(--foreground);background:var(--background);border:max(1px,var(--personality-input-border-width,1px)) solid color-mix(in srgb,var(--foreground) 50%,var(--background));border-radius:var(--personality-input-radius,var(--border-radius-md))}
input:focus-visible,select:focus-visible,button:focus-visible,a:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
button{margin-top:var(--spacing-lg);width:100%;padding:var(--spacing-sm) var(--spacing-md);font:inherit;font-weight:var(--personality-button-font-weight,700);text-transform:var(--personality-button-text-transform,none);color:var(--primary-foreground);background:var(--primary);border:var(--personality-border-width,1px) solid var(--primary);border-radius:var(--personality-button-radius,var(--border-radius-full));cursor:pointer;transition:var(--personality-transition,none)}
button:hover{filter:brightness(1.08)}
button+button{margin-top:var(--spacing-sm);color:var(--foreground);background:transparent;border-color:var(--border)}
a{color:var(--primary-text,var(--primary));font-weight:700}
.alt{margin:var(--spacing-lg) 0 0;padding-top:var(--spacing-md);border-top:1px solid var(--border);text-align:center;font-size:.95rem}
.ok{padding:var(--spacing-sm) var(--spacing-md);margin:var(--spacing-sm) 0;color:var(--success-text,var(--success));border:1px solid var(--success);border-radius:var(--personality-input-radius,var(--border-radius-md))}
.err{padding:var(--spacing-sm) var(--spacing-md);margin:var(--spacing-sm) 0;color:var(--danger-text,var(--danger));border:1px solid var(--danger);border-radius:var(--personality-input-radius,var(--border-radius-md))}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
@media (max-width:30rem){main{padding:var(--spacing-lg) var(--spacing-md)}}
`;

/** Brand mark: the client's own logo, else its initial on its primary color. */
const mark = ({ brand, logo }: PageTheme): string =>
  logo
    ? `<img src="${escapeHtml(logo)}" alt="" width="36" height="36">`
    : `<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">` +
      `<circle cx="20" cy="20" r="20" fill="var(--primary)"/>` +
      `<text x="20" y="27" text-anchor="middle" font-size="22" font-weight="700" fill="var(--primary-foreground)" font-family="var(--font-heading,sans-serif)">${escapeHtml(
        brand.charAt(0)
      )}</text></svg>`;

/** Resolved per OAuth client by the controller (see theme-models renderOAuthClientTheme). */
export interface PageTheme {
  brand: string;
  css: string;
  /** Data URI of the client's mark, when it has one. */
  logo?: string;
}

const shell = (theme: PageTheme, title: string, body: string): string =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8">` +
  `<meta name="viewport" content="width=device-width,initial-scale=1">` +
  `<meta name="referrer" content="same-origin">` +
  `<title>${escapeHtml(title)}</title><style>${
    theme.css
  }${LAYOUT}</style></head>` +
  `<body><main><div class="brand">${mark(theme)}<span>${escapeHtml(
    theme.brand
  )}</span></div>${body}</main></body></html>`;

const noticeBox = (notice?: string): string =>
  notice ? `<div class="ok" role="status">${escapeHtml(notice)}</div>` : '';

const altLink = (lead: string, label: string, href?: string): string =>
  href
    ? `<p class="alt">${escapeHtml(lead)} <a href="${escapeHtml(
        href
      )}">${escapeHtml(label)}</a></p>`
    : '';

export const loginPage = (opts: {
  theme: PageTheme;
  action: string;
  csrf: string;
  error?: string;
  email?: string;
  subject?: string;
  /** A success message, for example after confirming an email address. */
  notice?: string;
  /** Link to the hosted sign-up page, when the client offers one. */
  registerHref?: string;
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
      noticeBox(opts.notice) +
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
      altLink('New here?', 'Create an account', opts.registerHref)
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

/** What the approver of a Tuner Daemon pairing sees, from either flow. */
export interface PairingView {
  name: string;
  /** '' for a server on a home network only. */
  origin: string;
  fingerprint: string;
  /** The listing the server's admin asked for. */
  listed: boolean;
}

/** Render inside the form: it holds the `listed` field. */
const pairingBlock = (p: PairingView): string =>
  `<p>Server name: <strong>${escapeHtml(p.name)}</strong></p>` +
  `<p>Address: <strong>${
    p.origin ? escapeHtml(p.origin) : 'home network only'
  }</strong></p>` +
  `<p>Key fingerprint: <strong>${escapeHtml(
    p.fingerprint
  )}</strong><br><small>It should match the fingerprint shown on the server&#39;s admin page.</small></p>` +
  (p.origin
    ? `<label for="listed">Directory listing</label>` +
      `<select id="listed" name="listed">` +
      `<option value="false"${p.listed ? '' : ' selected'}>Unlisted</option>` +
      `<option value="true"${
        p.listed ? ' selected' : ''
      }>Listed</option></select>` +
      `<p><small>Listed servers can be found by other Optimistic Tanuki users. We check that the server can be reached over HTTPS.</small></p>`
    : `<p><small>This server will not be listed.</small></p>`) +
  '<p>Approving links this server to your account. Sync continues until you disconnect it.</p>';

export const tunerPairPage = (opts: {
  theme: PageTheme;
  action: string;
  csrf: string;
  pairing: PairingView;
  error?: string;
}): string =>
  shell(
    opts.theme,
    'Connect a Tuner Daemon server',
    `<h1>Connect this server?</h1>` +
      errorBox(opts.error) +
      `<form method="post" action="${escapeHtml(opts.action)}">` +
      pairingBlock(opts.pairing) +
      `<input type="hidden" name="csrf" value="${escapeHtml(opts.csrf)}">` +
      `<button type="submit" name="decision" value="approve">Approve</button>` +
      `<button type="submit" name="decision" value="deny">Deny</button></form>`
  );

export const deviceConfirmPage = (opts: {
  theme: PageTheme;
  action: string;
  csrf: string;
  userCode: string;
  clientName: string;
  /** Tuner Daemon pairing; Statocyst approvals leave this unset. */
  pairing?: PairingView;
  error?: string;
}): string =>
  opts.pairing
    ? shell(
        opts.theme,
        'Approve device',
        `<h1>Connect this server?</h1>` +
          errorBox(opts.error) +
          `<p>Only approve if you started this on your own server and the code is ` +
          `<strong>${escapeHtml(opts.userCode)}</strong>.</p>` +
          `<form method="post" action="${escapeHtml(opts.action)}">` +
          pairingBlock(opts.pairing) +
          `<input type="hidden" name="csrf" value="${escapeHtml(opts.csrf)}">` +
          `<input type="hidden" name="install" value="1">` +
          `<input type="hidden" name="user_code" value="${escapeHtml(
            opts.userCode
          )}">` +
          `<button type="submit" name="decision" value="approve">Approve</button>` +
          `<button type="submit" name="decision" value="deny">Deny</button></form>`
      )
    : shell(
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

const field = (id: string, label: string, attrs: string, value = ''): string =>
  `<label for="${id}">${escapeHtml(label)}</label>` +
  `<input id="${id}" name="${id}" ${attrs}${
    value ? ` value="${escapeHtml(value)}"` : ''
  }>`;

export const registerPage = (opts: {
  theme: PageTheme;
  action: string;
  csrf: string;
  loginHref: string;
  error?: string;
  values?: { fn?: string; ln?: string; email?: string; dateOfBirth?: string };
}): string =>
  shell(
    opts.theme,
    `Create your ${opts.theme.brand} account`,
    `<h1>Create an account</h1><p>Your ${escapeHtml(
      opts.theme.brand
    )} account is an Optimistic Tanuki account.</p>` +
      errorBox(opts.error) +
      `<form method="post" action="${escapeHtml(opts.action)}">` +
      `<input type="hidden" name="csrf" value="${escapeHtml(opts.csrf)}">` +
      field(
        'fn',
        'First name',
        'autocomplete="given-name" required maxlength="100"',
        opts.values?.fn
      ) +
      field(
        'ln',
        'Last name',
        'autocomplete="family-name" required maxlength="100"',
        opts.values?.ln
      ) +
      field(
        'email',
        'Email',
        'type="email" autocomplete="username" required maxlength="254"',
        opts.values?.email
      ) +
      field(
        'dateOfBirth',
        'Date of birth',
        'type="date" autocomplete="bday" required aria-describedby="dob-help"',
        opts.values?.dateOfBirth
      ) +
      `<p id="dob-help"><small>Used only to check eligibility. It is not shown on your profile.</small></p>` +
      field(
        'password',
        'Password',
        'type="password" autocomplete="new-password" required maxlength="256"'
      ) +
      field(
        'confirm',
        'Confirm password',
        'type="password" autocomplete="new-password" required maxlength="256"'
      ) +
      `<button type="submit">Create account</button></form>` +
      altLink('Have an account?', 'Sign in', opts.loginHref)
  );

export const checkEmailPage = (opts: {
  theme: PageTheme;
  loginHref: string;
  /** Set when the verification email could not be sent. */
  sendFailed?: boolean;
}): string =>
  shell(
    opts.theme,
    'Check your email',
    `<h1>Check your email</h1>` +
      (opts.sendFailed
        ? `<div class="err" role="alert">Your account was created, but we could not send the confirmation email. Please try again later.</div>`
        : `<p>We sent a link to confirm your email address. Open it to finish creating your account, then sign in.</p>`) +
      `<p class="alt"><a href="${escapeHtml(
        opts.loginHref
      )}">Back to sign in</a></p>`
  );

export const confirmEmailPage = (opts: {
  theme: PageTheme;
  action: string;
  csrf: string;
  token: string;
}): string =>
  shell(
    opts.theme,
    'Confirm your email',
    `<h1>Confirm your email</h1><p>Confirm this email address for your ${escapeHtml(
      opts.theme.brand
    )} account.</p>` +
      `<form method="post" action="${escapeHtml(opts.action)}">` +
      `<input type="hidden" name="csrf" value="${escapeHtml(opts.csrf)}">` +
      `<input type="hidden" name="token" value="${escapeHtml(opts.token)}">` +
      `<button type="submit">Confirm email</button></form>`
  );

export const tunerConsentPage = (opts: {
  theme: PageTheme;
  action: string;
  csrf: string;
  installation: import('@optimistic-tanuki/constants').TunerInstallation;
}): string =>
  shell(
    opts.theme,
    'Sign in to Tuner Daemon',
    `<h1>Sign in to ${escapeHtml(opts.installation.name)}?</h1>` +
      `<p>Operated by <strong>${escapeHtml(
        opts.installation.owner
      )}</strong> at <strong>${escapeHtml(
        opts.installation.origin
      )}</strong>.</p>` +
      '<p>This server will receive your OT account ID to start a local viewing session. It can associate your activity on this server with your account.</p>' +
      (opts.installation.version
        ? '<p>This server can read and update your private favorites, reminders, watch history and playback progress from all linked servers. Sync continues after sign-out until you disconnect in OT settings. The server keeps its last local copy after disconnect.</p><p>Social features use your OT profile and follows. Viewing stays private unless you share. Joining chat shows your name to the room.</p>'
        : '<p>Background sync is off. Sharing favorites, reminders, watch history or playback progress across servers will require separate permission. Signing out does not erase data already saved on this server.</p>') +
      `<form method="post" action="${escapeHtml(opts.action)}">` +
      `<input type="hidden" name="csrf" value="${escapeHtml(opts.csrf)}">` +
      '<button type="submit" name="decision" value="approve">Allow sign-in</button>' +
      '<button type="submit" name="decision" value="deny">Cancel</button></form>'
  );

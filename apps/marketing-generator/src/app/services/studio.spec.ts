import { dimensions, visibleDestination } from './studio-formats';
import { emailContent } from './studio-email';
import {
  blank,
  formats,
  type Format,
  extractBrief,
  draftText,
  matching,
  issues,
  applyStyle,
  styles,
  requestFor,
  artPrompt,
  missingPanels,
  editorialReview,
  socialCaption,
  supportingCopy,
} from './studio';
describe('Studio designs', () => {
  const flyer = {
    ...blank('flyer'),
    name: 'Pine Street Bikes',
    brief: 'Flat tire repairs. Walk-ins until 5 pm.',
    headline: 'Flat tire repairs.',
    body: 'Walk-ins until 5 pm.',
    action: 'Call 555-0142',
    photo: 'private-photo',
    logo: 'private-logo',
    prompt: 'orange bike',
  };
  it('keeps literal user copy and contact details when AI is off', () => {
    expect(draftText(flyer)).toEqual({
      headline: flyer.headline,
      body: flyer.body,
    });
    expect(issues(flyer)).toEqual([]);
  });
  it('does not send photo, logo or art instructions to the writer', () => {
    const req = requestFor(flyer);
    expect(JSON.stringify(req)).not.toMatch(/private-|orange bike/);
    expect(req.selectedOfferingId).toBeNull();
    expect(artPrompt(flyer)).not.toMatch(/555|Walk-ins/);
  });
  it('retains approved artwork and resets the crop for a new format', () => {
    const post = matching({ ...flyer, zoom: 2, body: 'Until 4 pm.' }, 'social');
    expect(post.caption).toContain('Until 4 pm.');
    expect(post.caption).not.toContain('5 pm');
    expect(post.photo).toBe(flyer.photo);
    expect(post.zoom).toBe(1);
    post.headline = 'New';
    expect(flyer.headline).toBe('Flat tire repairs.');
  });
  it('blocks invalid links, placeholders and unfinished brochures', () => {
    expect(issues({ ...flyer, link: 'javascript:void(0)' })).toHaveLength(1);
    expect(issues({ ...flyer, body: '[Your message]' })).toHaveLength(1);
    expect(issues(matching(flyer, 'brochure'))).toHaveLength(2);
  });
  it('provides distinct art directions', () => {
    expect(
      new Set(styles.map((_, i) => artPrompt({ ...flyer, ...applyStyle(i) })))
        .size
    ).toBe(styles.length);
  });
});

describe('Pasted brief', () => {
  it('identifies the shop and exact action locally', () => {
    expect(
      extractBrief(
        'Pine Street Bikes in Tifton fixes flat tires. Call 555-0142.'
      )
    ).toEqual({
      name: 'Pine Street Bikes',
      action: 'Call 555-0142',
      link: 'tel:5550142',
    });
  });
  it('does not infer missing facts from ordinary prose', () => {
    expect(extractBrief('Our first spring sale.')).toEqual({
      name: undefined,
      action: undefined,
      link: '',
    });
  });
});

it('separates a dated event from the name and action on short briefs', () => {
  expect(
    draftText({
      ...blank('ad'),
      name: 'Cedar Park',
      brief:
        'Cedar Park hosts a volunteer cleanup on May 2. Join us by the gate.',
      action: 'Join us by the gate',
    })
  ).toEqual({ headline: 'A volunteer cleanup', body: 'May 2.' });
});

describe('Format-specific readiness', () => {
  const base = {
    ...blank('flyer'),
    name: 'Bike shop',
    headline: 'Ride today',
    brief: 'Repairs',
    body: 'We fix flats.',
    action: 'Call us',
  };
  it('distinguishes a complete flyer from an incomplete card or email', () => {
    expect(issues(base)).toEqual([]);
    expect(issues({ ...base, qr: true })).toContain(
      'Add a valid link for the QR code.'
    );
    expect(
      issues({ ...base, qr: true, link: 'https://example.org/book' })
    ).toEqual([]);
    const card = matching(base, 'card');
    expect(issues(card)).toEqual(
      expect.arrayContaining([
        'Add a contact name.',
        'Add a phone number, email or website.',
      ])
    );
    expect(
      issues({ ...card, contact: 'Lee', phone: '555-0142', qr: true })
    ).toContain('Add a valid link for the QR code.');
    const mail = {
      ...matching(base, 'email'),
      footer: '12 Main St',
      preheader: 'A quick reminder',
      link: 'https://example.org/',
      unsubscribe: 'https://example.org/out',
    };
    expect(issues(mail)).toEqual([]);
    expect(issues({ ...mail, unsubscribe: 'javascript:alert(1)' })).toContain(
      'Add an HTTPS unsubscribe URL.'
    );
  });
  it('exports literal email copy with a related JPEG and working opt-out', () => {
    const email = {
      ...matching(base, 'email'),
      body: '<script> & test',
      photo: 'data:image/jpeg;base64,YWJj',
      unsubscribe: 'https://example.org/out',
    };
    const html = emailContent(email);
    expect(html).toContain('&lt;script&gt; &amp; test');
    expect(html).toContain('href="https://example.org/out"');
    const mime = emailContent(email, true);
    expect(mime).toContain('Content-ID: <artwork@signal-foundry.local>');
    expect(mime).toContain('Content-Type: multipart/related');
  });
  it('requires the location and time for an event', () => {
    expect(issues({ ...base, event: true })).toContain(
      'Add the event date and venue.'
    );
  });
  it('resets print choices when adapting a design and keeps brand colors', () => {
    const ad = matching({ ...base, variant: 1, bleed: true }, 'ad');
    expect(dimensions(ad)).toMatchObject({ width: 1200, height: 628 });
    expect(ad.bleed).toBe(false);
    expect(ad.ink).toBe(base.ink);
  });
});

describe('Campaign art direction and action paths', () => {
  const basic = {
    ...blank('flyer'),
    brief: 'A wooden sailboat',
    action: 'Visit the marina',
  };
  it('varies framing, retains the explicit subject, and does not ask for document mockups', () => {
    const directions = Object.keys(formats).map((f) =>
      artPrompt({ ...basic, format: f as Format, prompt: 'a cherry-red hull' })
    );
    expect(new Set(directions).size).toBe(7);
    for (const description of directions) {
      expect(description).toContain('a cherry-red hull');
      expect(description).not.toMatch(
        /flyer|business card|social post|tri-fold/i
      );
      expect(description).not.toContain(basic.brief);
    }
  });
  it('grounds every miniature in the offer and respects panel choices', () => {
    const brochure = {
      ...blank('brochure'),
      brief: 'Custom software for small shops. Call 555-232-1111',
      insideLeft: 'Retyping an order? Contact customer@example.com',
      miniatureSeries: true,
      prompt: 'Warm copper light',
    };
    const keys = missingPanels(brochure);
    expect(keys).toEqual(['body', 'insideLeft', 'insideCenter', 'insideRight']);
    const prompts = [
      artPrompt(brochure),
      ...keys.map((k) => artPrompt(brochure, k)),
    ];
    expect(new Set(prompts).size).toEqual(5);
    expect(artPrompt(brochure, 'insideLeft')).toContain(
      'duplicate order forms'
    );
    expect(artPrompt(brochure, 'insideCenter')).toContain(
      'connected software dashboards'
    );
    const different = {
      ...brochure,
      insideLeft: 'Scheduling appointments?',
      prompt: 'Warm amber lamps, sea glass and brushed copper',
    };
    expect(artPrompt(different, 'insideLeft')).toContain(
      'Scheduling appointments'
    );
    expect(artPrompt(different, 'insideCenter')).not.toMatch(
      /parcel|lamps|sea glass|brushed copper/
    );

    for (const prompt of prompts) {
      expect(prompt).toContain('Custom software');
      expect(prompt).toContain('Warm copper light');
      expect(prompt).not.toMatch(/555|example.com/);
    }
    expect(
      artPrompt({ ...brochure, brief: 'Repair wooden sailing boats' })
    ).toContain('Repair wooden sailing boats');
    expect(
      missingPanels({
        ...brochure,
        panelPhotos: { body: 'uploaded' },
        panelLayouts: { insideLeft: 'text' },
      })
    ).toEqual(['insideCenter', 'insideRight']);
    expect(missingPanels(basic)).toEqual([]);
  });
  it('keeps the length limit and gives each miniature its own scene', () => {
    const scenes = Object.keys(formats).map((f) =>
      artPrompt({
        ...basic,
        format: f as Format,
        miniatureSeries: true,
        prompt: 'copper '.repeat(120),
      })
    );
    expect(
      new Set(
        scenes.map((s) =>
          s.split('Handcrafted')[0].split('. ').slice(-2).join('')
        )
      ).size
    ).toBe(7);
    for (const prompt of scenes) {
      expect(prompt.length).toBeLessThanOrEqual(600);
      expect(prompt).toContain('no lettering');
    }
  });
  it('uses the action URL before the homepage and avoids duplicate contact lines', () => {
    const contact = {
      ...basic,
      website: 'https://example.org',
      link: 'https://example.org/book',
    };
    expect(visibleDestination(contact)).toBe('example.org/book');
    expect(
      visibleDestination({ ...contact, action: 'Go to example.org/book' })
    ).toBe('');
    expect(
      visibleDestination({
        ...contact,
        link: 'tel:5550142',
        action: 'Call 555-0142',
      })
    ).toBe('');
    expect(
      visibleDestination({ ...contact, link: 'javascript:alert(1)' })
    ).toBe('example.org');
  });
});

it('uses the supplied customer problem and keeps one exact social action', () => {
  const p = {
    ...blank('ad'),
    insideLeft: 'Entering orders twice?',
    insideRight: 'Bring an example.',
  };
  expect(requestFor(p).customApp.features).toBe(p.insideLeft);
  expect(
    socialCaption(
      'One order. Book a call now!',
      'Book a call',
      'https://example.org'
    )
  ).toBe('One order.\nBook a call\nhttps://example.org');
});

it('avoids repeating a subject or a booking instruction in generated support', () => {
  expect(
    supportingCopy(
      'Entering orders twice? Connect your tools. Schedule a free call today.',
      'Book a discovery call',
      'Entering orders twice?'
    )
  ).toBe('Connect your tools.');
  expect(
    socialCaption(
      'Connect your tools. Book a free 30-minute call.',
      'Book a free discovery call',
      ''
    )
  ).toBe('Connect your tools.\nBook a free discovery call');
});

it('flags repeated headlines and claims for review without blocking export', () => {
  const social = {
    ...blank('social'),
    headline: 'One order, three systems?',
    action: 'Call 555-0142',
    caption: 'We ensure seamless delivery.',
  };
  const email = { ...blank('email'), headline: 'One order, three systems' };
  expect(editorialReview(social, [social, email])).toEqual([
    expect.stringContaining('Email'),
    expect.stringContaining('ensure'),
    expect.stringContaining('seamless'),
  ]);
  expect(
    editorialReview({ ...social, caption: 'We build web apps.' }, [])
  ).toEqual([]);
});
it('only reviews copy that is printed on the card', () => {
  const card = {
    ...blank('card'),
    headline: 'Web apps',
    body: 'Streamline everything',
    insideCenter: 'We ensure a result.',
  };
  expect(editorialReview(card, [])).toEqual([]);
});
it('flags a repeated final sentence across formats while allowing shared calls to action', () => {
  const action = 'Book your free discovery call today';
  const flyer = {
    ...blank('flyer'),
    action,
    body: 'Build apps. Enter an order once, sync everywhere.\n' + action,
  };
  const post = {
    ...blank('social'),
    action,
    link: 'https://example.org/meet',
    caption: 'Enter an order once.\n' + action,
  };
  expect(editorialReview(post, [flyer, post])).toEqual([]);
  post.caption = 'Enter an order once, sync everywhere!\n' + action;
  expect(editorialReview(post, [flyer, post])).toEqual([
    expect.stringContaining('Flyer'),
  ]);
});

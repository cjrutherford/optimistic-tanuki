// Fold encoded words on character boundaries so non-ASCII subjects survive mail clients.
function utf8(value: string) {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function header(value: string) {
  const words: string[] = [];
  let chunk = '';
  for (const char of value.replace(/[\r\n]+/g, ' ').trim()) {
    if (utf8(chunk + char).length > 60) {
      words.push(utf8(chunk));
      chunk = '';
    }
    chunk += char;
  }
  words.push(utf8(chunk));
  return words.map((word) => '=?UTF-8?B?' + word + '?=').join('\r\n ');
}
function lines(encoded: string) {
  return encoded.match(/.{1,76}/g)?.join('\r\n') ?? '';
}
export function emailDraft(
  subject: string,
  body: string,
  html: string,
  image?: string
) {
  const part = (type: string, copy: string) => [
    '--sf-alternatives',
    'Content-Type: text/' + type + '; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    lines(utf8(copy)),
  ];
  return [
    'X-Unsent: 1',
    'Subject: ' + header(subject),
    'MIME-Version: 1.0',
    ...(image
      ? [
          'Content-Type: multipart/related; boundary="sf-related"',
          '',
          '--sf-related',
        ]
      : []),
    'Content-Type: multipart/alternative; boundary="sf-alternatives"',
    '',
    ...part('plain', body.replace(/\r?\n/g, '\r\n')),
    ...part(
      'html',
      html.replace(
        'src="../artwork.png"',
        'src="cid:artwork@signal-foundry.local"'
      )
    ),
    '--sf-alternatives--',
    ...(image
      ? [
          '--sf-related',
          'Content-Type: image/jpeg',
          'Content-Disposition: inline',
          'Content-ID: <artwork@signal-foundry.local>',
          'Content-Transfer-Encoding: base64',
          '',
          lines(image),
          '--sf-related--',
        ]
      : []),
    '',
  ].join('\r\n');
}

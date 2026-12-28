import { entrySplash } from '../shared/entry-splash.js';

export function googleReturnCsp(nonce) {
  return `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'`;
}

export function googleReturnHtml({ nonce, sessionKey }) {
  // Keep the destination fixed. Never interpolate credentials into markup or URLs.
  const key = JSON.stringify(sessionKey || '').replaceAll('<', '\\u003c');
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mushroom Battles</title></head><body>
${entrySplash({ nonce, callback: true })}
<script nonce="${nonce}">
  const screenEl = document.getElementById('entry-splash');
  function failed(storage) {
    const en = screenEl.lang === 'en';
    const message = screenEl.querySelector('.message');
    message.textContent = storage
      ? (en ? 'Allow site storage to sign in.' : 'Разрешите сайту сохранять данные для входа.')
      : (en ? 'Google sign-in failed.' : 'Не удалось войти через Google.');
    const link = document.createElement('a');
    link.href = '/';
    link.textContent = en ? 'Return to game' : 'Вернуться в игру';
    message.append(document.createElement('br'), link);
  }
  ${sessionKey ? `try {
    localStorage.setItem("sessionKey",${key});
    location.replace('/');
  } catch { failed(true); }` : 'failed(false);'}
</script></body></html>`;
}

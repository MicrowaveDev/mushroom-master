const origin = 'https://openvapor.app';

// A display hint for catalog previews before the platform replies.
export function isOpenVaporFrame(host = window) {
  if (host.parent === host) return false;
  const parentOrigin = host.location.ancestorOrigins?.[0];
  if (parentOrigin) return parentOrigin === origin;
  return host.document.referrer.startsWith(origin + '/');
}

// Only a locale hint is needed. Never use the platform profile as a login.
export function visitOpenVapor(host = window) {
  return new Promise(resolve => {
    if (host.parent === host) return resolve(null);
    const finish = language => {
      clearTimeout(timer);
      host.removeEventListener('message', receive);
      resolve(language);
    };
    const receive = event => {
      if (event.origin !== origin || event.source !== host.parent) return;
      const data = event.data;
      if (data?.openvapor !== 1 || typeof data.url !== 'string') return;
      finish(['ru', 'en'].includes(data.language) ? data.language : null);
    };
    const timer = setTimeout(() => finish(null), 3000);
    host.addEventListener('message', receive);
    host.parent.postMessage({ openvapor: 1, t: 'hello' }, origin);
  });
}

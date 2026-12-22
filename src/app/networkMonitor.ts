export interface ExternalRequestEntry {
  method: string;
  url: string;
  host: string;
  timestamp: number;
}

type Listener = (entries: ExternalRequestEntry[]) => void;

const entries: ExternalRequestEntry[] = [];
const listeners = new Set<Listener>();
let installed = false;

function isExternalUrl(rawUrl: string): {external: boolean; href: string; host: string} {
  try {
    const resolved = new URL(rawUrl, window.location.href);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return {external: false, href: resolved.href, host: ''};
    }
    const external = resolved.host !== window.location.host;
    return {external, href: resolved.href, host: resolved.host};
  } catch {
    return {external: false, href: rawUrl, host: ''};
  }
}

function recordExternal(method: string, rawUrl: string): void {
  const {external, href, host} = isExternalUrl(rawUrl);
  if (!external) return;
  entries.push({
    method: method.toUpperCase(),
    url: href,
    host,
    timestamp: Date.now(),
  });
  const snapshot = entries.slice();
  listeners.forEach((listener) => listener(snapshot));
}

export function installNetworkMonitor(): void {
  if (!import.meta.env.DEV || installed || typeof window === 'undefined') {
    return;
  }
  installed = true;

  try {
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const rawUrl =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      const method =
        init?.method ?? (input instanceof Request ? input.method : 'GET');
      recordExternal(method, rawUrl);
      return originalFetch(input, init);
    };
  } catch {
    // Ignore if window.fetch is non-configurable in the host environment
  }

  try {
    const xhrMeta = new WeakMap<XMLHttpRequest, {method: string; url: string}>();
    const originalOpen = XMLHttpRequest.prototype.open;
    const originalSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function openPatched(
      method: string,
      url: string | URL,
      async?: boolean,
      username?: string | null,
      password?: string | null,
    ): void {
      xhrMeta.set(this, {method, url: String(url)});
      originalOpen.call(this, method, url, async ?? true, username, password);
    };

    XMLHttpRequest.prototype.send = function sendPatched(
      body?: Document | XMLHttpRequestBodyInit | null,
    ): void {
      const meta = xhrMeta.get(this);
      if (meta) {
        recordExternal(meta.method, meta.url);
      }
      originalSend.call(this, body);
    };
  } catch {
    // Ignore if XMLHttpRequest prototype is non-configurable
  }
}

export function getExternalRequests(): ExternalRequestEntry[] {
  return entries.slice();
}

export function subscribeExternalRequests(listener: Listener): () => void {
  listeners.add(listener);
  listener(entries.slice());
  return () => {
    listeners.delete(listener);
  };
}

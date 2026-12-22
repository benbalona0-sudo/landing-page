import {useEffect, useState} from 'react';

const ROUTE_SYNC_EVENT = 'lumo:route-sync';

function normalizeHashPath(hash: string): string {
  const raw = hash.replace(/^#/, '');
  if (!raw || raw === '/') {
    return '/';
  }
  return raw.startsWith('/') ? raw : `/${raw}`;
}

export function getCurrentRoute(): string {
  if (typeof window === 'undefined') {
    return '/';
  }
  return normalizeHashPath(window.location.hash);
}

export function navigate(path: string): void {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  window.location.hash = `#${normalized}`;
}

export function replaceRoute(path: string): void {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const targetHash = `#${normalized}`;
  if (window.location.hash !== targetHash) {
    try {
      window.history.replaceState(null, '', targetHash);
      window.dispatchEvent(new Event(ROUTE_SYNC_EVENT));
    } catch {
      window.location.hash = targetHash;
    }
  }
}

export function useHashRoute(): string {
  const [route, setRoute] = useState<string>(() => getCurrentRoute());

  useEffect(() => {
    const hash = window.location.hash;
    const isOAuthHash =
      hash.includes('access_token=') ||
      hash.includes('refresh_token=') ||
      hash.includes('error=');
    if (!hash && !isOAuthHash) {
      try {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`);
      } catch {
        // Ignore restricted history state in sandboxed frames
      }
    }
    const handleRouteChange = () => {
      setRoute(getCurrentRoute());
    };
    window.addEventListener('hashchange', handleRouteChange);
    window.addEventListener(ROUTE_SYNC_EVENT, handleRouteChange);
    return () => {
      window.removeEventListener('hashchange', handleRouteChange);
      window.removeEventListener(ROUTE_SYNC_EVENT, handleRouteChange);
    };
  }, []);

  return route;
}

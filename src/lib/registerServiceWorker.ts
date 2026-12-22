import {useSyncExternalStore} from 'react';

interface CapacitorLike {
  isNativePlatform?: () => boolean;
}

function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const cap = (window as Window & {Capacitor?: CapacitorLike}).Capacitor;
  return Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
}

/**
 * Enregistre le service worker de cache léger uniquement en production web.
 * Désactivé automatiquement dans l'APK Capacitor et en développement.
 */
export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  if (!import.meta.env.PROD || isCapacitorNative()) {
    return;
  }
  if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') {
    return;
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', {scope: './'}).catch(() => {
      // Échec silencieux si le navigateur ou l'iframe bloque le service worker.
    });
  });
}

function getOnlineSnapshot(): boolean {
  if (typeof navigator === 'undefined') {
    return true;
  }
  return navigator.onLine !== false;
}

function subscribeOnline(listener: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => undefined;
  }
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(subscribeOnline, getOnlineSnapshot, () => true);
}

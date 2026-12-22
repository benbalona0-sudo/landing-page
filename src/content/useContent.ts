import {useEffect, useState} from 'react';
import {readAllPremiumEntries} from '../services/premiumContentStore';
import {
  getDevMode,
  loadContent,
  subscribeDevMode,
  type ContentBundle,
} from './loader.js';

let cachedBundle: ContentBundle | null = null;
let inflightPromise: Promise<ContentBundle> | null = null;
const bundleListeners = new Set<(bundle: ContentBundle) => void>();

function notifyBundleListeners(bundle: ContentBundle): void {
  for (const listener of bundleListeners) {
    try {
      listener(bundle);
    } catch {
      // ignore listener errors
    }
  }
}

async function loadCombinedBundle(): Promise<ContentBundle> {
  const premiumEntries = await readAllPremiumEntries();
  return loadContent({premiumEntries});
}

function fetchBundleOnce(): Promise<ContentBundle> {
  if (cachedBundle) {
    return Promise.resolve(cachedBundle);
  }
  if (!inflightPromise) {
    inflightPromise = loadCombinedBundle().then((bundle) => {
      cachedBundle = bundle;
      notifyBundleListeners(bundle);
      return bundle;
    });
  }
  return inflightPromise;
}

export async function refreshContentBundle(): Promise<ContentBundle> {
  inflightPromise = loadCombinedBundle().then((bundle) => {
    cachedBundle = bundle;
    notifyBundleListeners(bundle);
    return bundle;
  });
  return inflightPromise;
}

export function useContent(options?: {skip?: boolean}): {
  bundle: ContentBundle | null;
  devMode: boolean;
  loading: boolean;
} {
  const skip = Boolean(options?.skip);
  const [bundle, setBundle] = useState<ContentBundle | null>(() =>
    skip ? null : cachedBundle,
  );
  const [devMode, setDevMode] = useState<boolean>(() => getDevMode());
  const [loading, setLoading] = useState<boolean>(() =>
    skip ? false : cachedBundle === null,
  );

  useEffect(() => {
    let active = true;
    const onBundle = (next: ContentBundle) => {
      if (!active) return;
      setBundle(next);
      setLoading(false);
    };
    bundleListeners.add(onBundle);

    if (!skip && !cachedBundle) {
      setLoading(true);
      void fetchBundleOnce().then(onBundle);
    } else if (skip) {
      setLoading(false);
    }
    const unsub = subscribeDevMode(setDevMode);
    return () => {
      active = false;
      bundleListeners.delete(onBundle);
      unsub();
    };
  }, [skip]);

  return {bundle, devMode, loading};
}

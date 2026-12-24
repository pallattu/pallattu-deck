export type SiteThemeMode = 'light' | 'dark';

const THEME_COOKIE_NAME = 'pallattu_theme';
const THEME_STORAGE_KEY = 'pallattu-theme';
const COOKIE_MAX_AGE_SECONDS = 31_536_000;

function isPallattuHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'pallattu.dev' || lower.endsWith('.pallattu.dev');
}

function readThemeCookie(): SiteThemeMode | null {
  if (typeof document === 'undefined' || !document.cookie) return null;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(`${THEME_COOKIE_NAME}=`)) continue;
    const value = trimmed.slice(THEME_COOKIE_NAME.length + 1).trim();
    if (value === 'light' || value === 'dark') return value;
  }
  return null;
}

export function readStoredTheme(fallback?: SiteThemeMode): SiteThemeMode {
  const fromCookie = readThemeCookie();
  if (fromCookie) return fromCookie;

  try {
    const fromStorage = typeof window !== 'undefined' ? window.localStorage.getItem(THEME_STORAGE_KEY) : null;
    if (fromStorage === 'light' || fromStorage === 'dark') return fromStorage;
  } catch {
    // Storage may be unavailable in restricted contexts
  }

  if (fallback) return fallback;

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  }
  return 'light';
}

export function persistTheme(mode: SiteThemeMode): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage write errors
  }

  if (typeof document === 'undefined') return;
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const prodAttrs = isPallattuHost(hostname) ? '; Domain=.pallattu.dev; Secure' : '';
  document.cookie = `${THEME_COOKIE_NAME}=${mode}; Path=/; Max-Age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax${prodAttrs}`;
}

export interface SiteUrls {
  hub: string;
  deck: string;
  flow: string;
  mcp: string;
  productUrl: (tab: string) => string;
}

export const STANDALONE_PRODUCTS = new Set([
  'flow',
  'table',
  'charts',
  'ui',
  'schedule',
  'forms',
  'query',
  'diff',
  'ingest',
  'export',
  'transport',
  'layout',
]);

/**
 * Return the dedicated subdomain URL for a product when running on *.pallattu.dev
 * and the user is not already on that product's host. Returns null on local dev hosts
 * or for products without a dedicated subdomain (so callers fall back to internal routing).
 */
export function getDedicatedProductDomainUrl(
  product: string,
  loc?: Pick<Location, 'hostname' | 'origin'>
): string | null {
  const hostname =
    loc?.hostname ?? (typeof window !== 'undefined' ? window.location.hostname : '');
  if (!isPallattuHost(hostname)) return null;
  if (!STANDALONE_PRODUCTS.has(product)) return null;

  const targetHost = `${product}.pallattu.dev`;
  if (hostname.toLowerCase() === targetHost) return null;
  return `https://${targetHost}/`;
}

export function resolveSiteUrls(
  loc?: Pick<Location, 'hostname' | 'origin'>
): SiteUrls {
  const hostname =
    loc?.hostname ?? (typeof window !== 'undefined' ? window.location.hostname : '');
  const onProd = isPallattuHost(hostname);

  if (onProd) {
    return {
      hub: 'https://pallattu.dev/',
      deck: 'https://deck.pallattu.dev/',
      flow: 'https://flow.pallattu.dev/',
      mcp: 'https://mcp.pallattu.dev/flow',
      productUrl: (tab: string): string => {
        if (STANDALONE_PRODUCTS.has(tab)) return `https://${tab}.pallattu.dev/`;
        if (tab === 'studio' || tab === 'deck') return 'https://deck.pallattu.dev/';
        return `https://deck.pallattu.dev/#${tab}`;
      },
    };
  }

  return {
    hub: '/sites/hub/',
    deck: '/',
    flow: '/sites/flow/',
    mcp: 'https://mcp.pallattu.dev/flow',
    productUrl: (tab: string): string => {
      if (STANDALONE_PRODUCTS.has(tab)) return `/sites/${tab}/`;
      if (tab === 'studio' || tab === 'deck') return '/';
      return `/#${tab}`;
    },
  };
}

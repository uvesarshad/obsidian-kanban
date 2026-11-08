import { afterEach, describe, expect, it, vi } from 'vitest';

// src/lang/helpers.ts reads the language from localStorage once, at import time.
async function loadT(language: string) {
  vi.resetModules();
  vi.stubGlobal('window', { localStorage: { getItem: () => language } });
  const mod = await import('src/lang/helpers');
  return mod.t;
}

describe('locale map', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('serves Ukrainian strings (Cyrillic) for uk, not the Turkish module', async () => {
    const t = await loadT('uk');
    expect(t('Open card')).toMatch(/[Ѐ-ӿ]/);
    expect(t('Open card')).toBe('Відкрити картку');
  });

  it('uk and tr resolve to different translations', async () => {
    const uk = (await loadT('uk'))('Open card');
    const tr = (await loadT('tr'))('Open card');
    expect(uk).not.toBe(tr);
    expect(tr).not.toMatch(/[Ѐ-ӿ]/);
  });

  it('falls back to English for unknown locales', async () => {
    const t = await loadT('xx');
    expect(t('Open card')).toBe('Open card');
  });
});

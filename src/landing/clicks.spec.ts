import { ClickGuard, cleanClick, DEDUPE_MS, MAX_PER_HOUR } from './clicks';

describe('cleanClick', () => {
  it('accepts known buttons', () => {
    expect(cleanClick({ target: 'support', place: 'footer', lang: 'ru' })).toEqual({ target: 'support', place: 'footer', lang: 'ru' });
  });

  it('drops unknown targets, places and odd languages', () => {
    expect(cleanClick({ target: 'admin', place: 'footer' })).toBeNull();
    expect(cleanClick({ target: 'support', place: 'x' })).toBeNull();
    expect(cleanClick(null)).toBeNull();
    expect(cleanClick({ target: 'bot', place: 'hero', lang: '<script>' })).toEqual({ target: 'bot', place: 'hero', lang: null });
  });
});

describe('ClickGuard', () => {
  it('ignores a repeat of the same button within the window', () => {
    const g = new ClickGuard();
    expect(g.allow('1.1.1.1', 'support:footer', 0)).toBe(true);
    expect(g.allow('1.1.1.1', 'support:footer', DEDUPE_MS - 1)).toBe(false);
    expect(g.allow('1.1.1.1', 'support:final', 1)).toBe(true);
    expect(g.allow('1.1.1.1', 'support:footer', DEDUPE_MS + 1)).toBe(true);
  });

  it('caps clicks per IP per hour', () => {
    const g = new ClickGuard();
    for (let i = 0; i < MAX_PER_HOUR; i++) expect(g.allow('2.2.2.2', `bot:k${i}`, i)).toBe(true);
    expect(g.allow('2.2.2.2', 'bot:more', MAX_PER_HOUR)).toBe(false);
    expect(g.allow('3.3.3.3', 'bot:more', MAX_PER_HOUR)).toBe(true);
    expect(g.allow('2.2.2.2', 'bot:later', 3_600_001)).toBe(true);
  });
});

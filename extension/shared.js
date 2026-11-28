// Shared by the popup and the content script.
// eslint-disable-next-line no-unused-vars
const ASE = (() => {
  // Safe defaults. The floors below cannot be lowered from the popup: they keep
  // the pace close to a person reading the results, which is what kept the
  // original LNMIIT run free of any LinkedIn warning.
  const DEFAULTS = { minDelay: 8, maxDelay: 16, maxPages: 100, dailyCap: 100 };
  const FLOORS = { minDelay: 6, gap: 4, keywordBreakMin: 30, keywordBreakMax: 60 };

  const normalizeSettings = (s = {}) => {
    const n = (v, d) => (Number.isFinite(Number(v)) && v !== '' ? Number(v) : d);
    let minDelay = Math.max(FLOORS.minDelay, n(s.minDelay, DEFAULTS.minDelay));
    let maxDelay = Math.max(minDelay + FLOORS.gap, n(s.maxDelay, DEFAULTS.maxDelay));
    const maxPages = Math.min(100, Math.max(1, Math.round(n(s.maxPages, DEFAULTS.maxPages))));
    const dailyCap = Math.min(300, Math.max(1, Math.round(n(s.dailyCap, DEFAULTS.dailyCap))));
    return { minDelay, maxDelay, maxPages, dailyCap };
  };

  // People search URL for one keyword ('' = everyone) at one school.
  const searchUrl = (item, page) => {
    const u = new URL('https://www.linkedin.com/search/results/people/');
    if (item.keyword) u.searchParams.set('keywords', item.keyword);
    u.searchParams.set('origin', 'FACETED_SEARCH');
    u.searchParams.set('schoolFilter', JSON.stringify([String(item.schoolId)]));
    if (page > 1) u.searchParams.set('page', String(page));
    return u.toString();
  };

  // School id from a people-search URL that has the School filter applied.
  const schoolIdFromUrl = href => {
    try {
      const raw = new URL(href).searchParams.get('schoolFilter');
      if (!raw) return '';
      const ids = JSON.parse(raw);
      return Array.isArray(ids) && ids.length ? String(ids[0]) : '';
    } catch { return ''; }
  };

  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const CSV_COLS = ['name', 'headline', 'location', 'current_or_past', 'profile_url', 'found_by', 'school_id', 'first_seen'];
  const toCsv = people => {
    const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = people.map(p => [p.name, p.headline, p.location, p.snippet, p.url,
      (p.keywords || []).join('; '), p.schoolId, p.firstSeen].map(esc).join(','));
    return '﻿' + [CSV_COLS.join(','), ...rows].join('\r\n');   // BOM so Excel reads UTF-8
  };

  return { DEFAULTS, FLOORS, normalizeSettings, searchUrl, schoolIdFromUrl, today, toCsv };
})();

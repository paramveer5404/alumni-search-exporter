/* Alumni Search Exporter - content script
 *
 * Runs on linkedin.com in the user's own logged-in tab. When a job started from
 * the popup is active in this tab, it reads the people-search results that are
 * already on the screen, saves them, waits, and opens the next page. It never
 * opens individual profiles, never uses any LinkedIn API, and stops on its own
 * as soon as LinkedIn shows a limit, a security check or a login page.
 */
(() => {
  'use strict';
  if (window.__aseLoaded) return;
  window.__aseLoaded = true;

  // The popup opens the first page with #ase-job=<id>. Remember the id for this
  // tab only (sessionStorage), so a job never runs in more than one tab.
  const marker = location.hash.match(/ase-job=([\w-]+)/);
  if (marker) {
    sessionStorage.setItem('aseJob', marker[1]);
    history.replaceState(history.state, '', location.pathname + location.search);
  }

  // ---------------------------------------------------------------- reading

  const HIDDEN_RE = /view .+?['’]s? profile/gi;                          // screen-reader text
  const DEGREE_RE = /\s*•\s*(1st|2nd|3rd\+?)(\s*degree connection)?\s*$/i; // "Name • 2nd"
  const MENTION_RE = /mutual connection|followed by|also follow|shared connection|in common/i;
  const NOISE = [
    /^•?\s*(1st|2nd|3rd\+?)$/i, /degree connection$/i, /^status is /i,
    /^(connect|message|follow|following|pending|invite sent|view profile|verified|premium|open to work|hiring)$/i,
    /^[·•]$/, /mutual connections?/i,
    /^[·•]?\s*[\d.,]+\s*[km]?\+?\s+followers?$/i,
    /^(view|visit|see) my \w+( \w+)?$/i, /^book an? (appointment|call|meeting)$/i,
    /^see (open )?(roles|jobs)$/i, /^view (services|jobs)$/i,
  ];
  const LIMIT_RE = new RegExp(['commercial use limit', 'reached the (monthly )?(search )?limit',
    'you(\'|’)ve reached', 'let us know you(\'|’)re not a robot', 'security verification',
    'unusual activity', 'verify you(\'|’)re a human'].join('|'), 'i');

  const text = el => (el && el.innerText) || '';
  const cleanUrl = href => {
    try {
      const m = new URL(href, location.origin).pathname.match(/^\/in\/([^/?#]+)/);
      return m ? `https://www.linkedin.com/in/${m[1]}/` : null;
    } catch { return null; }
  };
  const root = () => document.querySelector('main') || document.body;
  const profileLinks = () => [...root().querySelectorAll('a[href*="/in/"]')].filter(a => cleanUrl(a.href));
  const cleanLine = s => s.replace(HIDDEN_RE, '').replace(DEGREE_RE, '').replace(/\s+/g, ' ').trim();
  const linesOf = el => [...new Set(text(el).split('\n').map(cleanLine).filter(Boolean))];

  // A name inside "A and B are mutual connections", not a result of its own.
  const isMention = a => {
    const own = text(a).trim().length;
    for (let el = a.parentElement, i = 0; el && i < 8; el = el.parentElement, i++) {
      const t = text(el).trim();
      if (t.length <= own) continue;
      return !t.includes('\n') && t.length < 300 && MENTION_RE.test(t);
    }
    return false;
  };

  // A person's card: the largest block that still contains only this person.
  const cardFor = (a, mains) => {
    const people = el => new Set([...el.querySelectorAll('a[href*="/in/"]')]
      .filter(x => mains.has(x)).map(x => cleanUrl(x.href)));
    let el = a;
    while (el.parentElement && el.parentElement !== document.body) {
      if (people(el.parentElement).size > 1) return el;
      el = el.parentElement;
    }
    return el;
  };

  const nameOf = (a, card) => {
    for (const x of [a, ...card.querySelectorAll('a[href*="/in/"]')]) {
      const hidden = x.querySelector('span[aria-hidden="true"]');
      const t = cleanLine((text(hidden || x).split('\n')[0]) || '');
      if (t) return t;
    }
    return linesOf(card)[0] || '';
  };

  const scrapePage = () => {
    const mains = new Set(profileLinks().filter(a => !isMention(a)));
    const rows = new Map();
    for (const a of mains) {
      const url = cleanUrl(a.href);
      if (rows.has(url)) continue;                 // photo and name link to the same person
      const card = cardFor(a, mains);
      const name = nameOf(a, card);
      const lines = linesOf(card).filter(l => l !== name && !NOISE.some(r => r.test(l)));
      rows.set(url, { name, url, headline: lines[0] || '', location: lines[1] || '', snippet: lines.slice(2).join(' | ') });
    }
    let list = [...rows.values()];
    if (list.some(r => r.headline)) list = list.filter(r => r.headline);   // drop bare name mentions
    return list;
  };

  const limited = () => LIMIT_RE.test(text(document.body)) || /checkpoint|authwall|login|uas\//.test(location.pathname);
  const noResults = () => /no results found|try removing filters|no results for/i.test(text(root()));
  // Is there a next results page? Only the Next button that sits with the
  // "Page 1, 2, 3 ..." buttons counts, never a carousel arrow elsewhere.
  const nextPageExists = () => {
    const all = [...document.querySelectorAll('button, a[role="button"], a[aria-label]')];
    const label = b => (b.getAttribute('aria-label') || text(b)).trim();
    const enabled = b => !b.disabled && b.getAttribute('aria-disabled') !== 'true';
    const isNext = b => /^next( page)?$/i.test(label(b));
    const pages = all.filter(x => /^page \d+$/i.test(label(x)));
    if (pages.length) {
      let area = pages[0].parentElement;
      while (area && !pages.every(p => area.contains(p))) area = area.parentElement;
      for (let i = 0; i < 3 && area; i++, area = area.parentElement) {
        const n = all.find(b => isNext(b) && area.contains(b));
        if (n) return enabled(n);
      }
      const cur = Number(new URL(location.href).searchParams.get('page') || 1);
      return pages.some(p => enabled(p) && label(p).toLowerCase() === `page ${cur + 1}`);
    }
    const lastLink = profileLinks().at(-1);
    return all.some(b => isNext(b) && enabled(b) && lastLink &&
      (lastLink.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING));
  };

  // ---------------------------------------------------------------- pacing

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rand = (a, b) => a + Math.random() * (b - a);
  const waitFor = async (fn, ms) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (fn()) return true; await sleep(500); }
    return false;
  };
  // LinkedIn loads cards as you scroll: scroll gently to the last card until no new ones appear.
  const loadAllOnPage = async () => {
    let last = -1;
    for (let i = 0; i < 10; i++) {
      const links = profileLinks();
      if (links.length === last) break;
      last = links.length;
      links[links.length - 1]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      await sleep(rand(900, 2300));
    }
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    await sleep(rand(800, 1500));
  };

  // ---------------------------------------------------------------- storage

  const get = keys => chrome.storage.local.get(keys);
  const set = obj => chrome.storage.local.set(obj);

  const savePeople = async (list, item) => {
    const { people = {} } = await get('people');
    const label = item.keyword || '(everyone)';
    let added = 0;
    for (const r of list) {
      const key = r.url.toLowerCase();
      const old = people[key];
      if (!old) {
        people[key] = { ...r, schoolId: item.schoolId, keywords: [label], firstSeen: ASE.today() };
        added++;
      } else {
        if (!old.headline && r.headline) Object.assign(old, r);
        if (!old.keywords.includes(label)) old.keywords.push(label);
      }
    }
    await set({ people });
    return { added, total: Object.keys(people).length };
  };

  const bumpDaily = async () => {
    const { daily } = await get('daily');
    const d = daily && daily.date === ASE.today() ? daily : { date: ASE.today(), pages: 0 };
    d.pages++;
    await set({ daily: d });
    return d;
  };

  const updateJob = async patch => {
    const { job } = await get('job');
    if (!job) return null;
    Object.assign(job, patch);
    await set({ job });
    return job;
  };

  const endJob = async (status, message) => {
    const job = await updateJob({ running: false, status, message, nextAt: null });
    overlay.render(job);
  };

  // ---------------------------------------------------------------- overlay

  const overlay = (() => {
    let host, box, stopBtn;
    const ensure = () => {
      if (host) return;
      host = document.createElement('div');
      host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;';
      const shadow = host.attachShadow({ mode: 'open' });
      shadow.innerHTML = `
        <style>
          .card{font:13px/1.45 system-ui,Segoe UI,Arial,sans-serif;width:300px;background:#fff;color:#1f2328;
            border:1px solid #d0d7de;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.18);padding:12px 14px}
          .t{font-weight:600;margin-bottom:4px} .s{color:#57606a;white-space:pre-line}
          button{margin-top:8px;border:1px solid #cf222e;background:#fff;color:#cf222e;border-radius:6px;padding:4px 10px;cursor:pointer}
          button[hidden]{display:none}
        </style>
        <div class="card"><div class="t">Alumni Search Exporter</div><div class="s"></div><button>Stop</button></div>`;
      box = shadow.querySelector('.s');
      stopBtn = shadow.querySelector('button');
      stopBtn.addEventListener('click', () => endJob('stopped', 'Stopped by you. Progress is saved: use Resume in the popup.'));
      (document.body || document.documentElement).appendChild(host);
    };
    const render = (job, extra = '') => {
      if (!job) return;
      ensure();
      const item = job.queue[job.index] || {};
      const what = item.keyword ? `"${item.keyword}"` : 'everyone';
      const head = job.running
        ? `Search ${job.index + 1}/${job.queue.length}: ${what}, page ${job.page}`
        : (job.message || 'Not running.');
      box.textContent = [head, extra].filter(Boolean).join('\n');
      stopBtn.hidden = !job.running;
    };
    return { render };
  })();

  // ---------------------------------------------------------------- one step

  let busy = false;
  const step = async () => {
    if (busy) return;
    const { job, settings } = await get(['job', 'settings']);
    if (!job || !job.running || sessionStorage.getItem('aseJob') !== job.id) return;
    busy = true;
    try {
      const s = ASE.normalizeSettings(settings);
      if (!/^\/search\/results\/people\/?$/.test(location.pathname)) {
        return endJob('stopped', `LinkedIn opened a different page (${location.pathname}), so the run stopped to keep the account safe.`);
      }
      overlay.render(job, 'Reading this page...');
      await waitFor(() => profileLinks().length > 0 || noResults() || limited(), 25000);
      if (limited()) return endJob('stopped', 'LinkedIn showed a limit or a security check. Stopped. Wait a day before trying again.');
      await loadAllOnPage();
      if (limited()) return endJob('stopped', 'LinkedIn showed a limit or a security check. Stopped. Wait a day before trying again.');

      const item = job.queue[job.index];
      const list = scrapePage();
      if (!list.length && job.page === 1 && !noResults()) {
        return endJob('stopped', 'Could not read any results on this page. LinkedIn may have changed its layout; see Troubleshooting in the README.');
      }
      const { added, total } = await savePeople(list, item);
      const daily = await bumpDaily();
      const log = (job.log || []).slice(-40);
      log.push(`${item.keyword || '(everyone)'} p${job.page}: ${list.length} on page, ${added} new`);

      // Was it stopped while we were reading?
      const fresh = (await get('job')).job;
      if (!fresh || !fresh.running) return;

      let next;
      let wait;
      if (list.length && job.page < s.maxPages && nextPageExists()) {
        next = { index: job.index, page: job.page + 1 };
        wait = rand(s.minDelay, s.maxDelay);
      } else if (job.index + 1 < job.queue.length) {
        next = { index: job.index + 1, page: 1 };
        wait = rand(ASE.FLOORS.keywordBreakMin, ASE.FLOORS.keywordBreakMax);
      } else {
        await updateJob({ log, pagesDone: (job.pagesDone || 0) + 1 });
        return endJob('done', `Finished. ${total} people saved in total. Open the popup and click Export CSV.`);
      }
      if (daily.pages >= s.dailyCap) {
        await updateJob({ ...next, log, pagesDone: (job.pagesDone || 0) + 1 });
        return endJob('paused', `Daily limit of ${s.dailyCap} pages reached. Progress is saved: click Resume tomorrow.`);
      }

      const updated = await updateJob({ ...next, log, pagesDone: (job.pagesDone || 0) + 1, nextAt: Date.now() + wait * 1000 });
      const summary = `${list.length} people on this page, ${added} new, ${total} saved.`;
      for (let left = Math.round(wait); left > 0; left--) {
        const now = (await get('job')).job;
        if (!now || !now.running) return;
        overlay.render({ ...job, running: true }, `${summary}\nNext page in ${left}s (pages today: ${daily.pages}/${s.dailyCap}).`);
        await sleep(1000);
      }
      const now = (await get('job')).job;
      if (!now || !now.running) return;
      location.href = ASE.searchUrl(updated.queue[updated.index], updated.page);
    } catch (err) {
      await endJob('stopped', `Stopped because of an error: ${err && err.message ? err.message : err}`);
    } finally {
      busy = false;
    }
  };

  // Redraw the overlay when the job changes (Stop from the popup, etc.).
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.job) return;
    const job = changes.job.newValue;
    if (job && sessionStorage.getItem('aseJob') === job.id && !job.running) overlay.render(job);
  });

  const start = () => setTimeout(step, 1500);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();

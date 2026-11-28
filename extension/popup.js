/* global ASE */
const $ = id => document.getElementById(id);
const get = keys => chrome.storage.local.get(keys);
const set = obj => chrome.storage.local.set(obj);
const say = (text, ok = false) => { $('msg').textContent = text; $('msg').className = ok ? 'msg ok' : 'msg'; };

const activeTab = async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
const isLinkedIn = tab => !!tab && /^https:\/\/www\.linkedin\.com\//.test(tab.url || '');

// Open (or reuse) the LinkedIn tab at the job's current page. The #ase-job marker
// tells the content script in that tab that it owns this job.
const openJobPage = async job => {
  const url = `${ASE.searchUrl(job.queue[job.index], job.page)}#ase-job=${job.id}`;
  const tab = await activeTab();
  if (isLinkedIn(tab)) await chrome.tabs.update(tab.id, { url });
  else await chrome.tabs.create({ url });
};

const readSettingsForm = () => ASE.normalizeSettings({
  minDelay: $('minDelay').value, maxDelay: $('maxDelay').value,
  maxPages: $('maxPages').value, dailyCap: $('dailyCap').value,
});

const fillSettingsForm = s => {
  $('minDelay').value = s.minDelay; $('maxDelay').value = s.maxDelay;
  $('maxPages').value = s.maxPages; $('dailyCap').value = s.dailyCap;
};

const refresh = async () => {
  const { job, people = {}, daily, settings, form = {} } = await get(['job', 'people', 'daily', 'settings', 'form']);
  const s = ASE.normalizeSettings(settings);
  const pagesToday = daily && daily.date === ASE.today() ? daily.pages : 0;
  const saved = Object.keys(people).length;

  let line = 'No search yet.';
  if (job) {
    const item = job.queue[job.index] || {};
    const what = item.keyword ? `"${item.keyword}"` : 'everyone';
    if (job.running) line = `Running: search ${job.index + 1} of ${job.queue.length} (${what}), page ${job.page}.`;
    else line = job.message || `Last run: ${job.status}.`;
  }
  $('status').textContent = `${line}\nPeople saved: ${saved}. Pages read today: ${pagesToday} of ${s.dailyCap}.`;

  $('start').hidden = !!(job && job.running);
  $('stop').hidden = !(job && job.running);
  $('resume').hidden = !(job && !job.running && (job.status === 'paused' || job.status === 'stopped'));
  $('export').disabled = saved === 0;
  return { job, s, pagesToday, saved, form };
};

const saveForm = () => set({
  form: {
    schoolId: $('schoolId').value.trim(), schoolName: $('schoolName').value.trim(),
    keywords: $('keywords').value, mode: document.querySelector('input[name="mode"]:checked').value,
  },
});

const init = async () => {
  const { s, form } = await refresh();
  fillSettingsForm(s);
  $('schoolId').value = form.schoolId || '';
  $('schoolName').value = form.schoolName || '';
  $('keywords').value = form.keywords || '';
  if (form.mode === 'all') document.querySelector('input[value="all"]').checked = true;

  // Pre-fill the school from the open search page, if it has the School filter.
  const tab = await activeTab();
  const fromTab = isLinkedIn(tab) ? ASE.schoolIdFromUrl(tab.url) : '';
  if (fromTab && !$('schoolId').value) $('schoolId').value = fromTab;
};

$('detect').addEventListener('click', async () => {
  const tab = await activeTab();
  const id = isLinkedIn(tab) ? ASE.schoolIdFromUrl(tab.url) : '';
  if (id) { $('schoolId').value = id; await saveForm(); say(`School ID ${id} taken from this tab.`, true); }
  else say('No School filter found in this tab. On LinkedIn: search People, click "All filters", choose your college under School, then try again.');
});

['schoolId', 'schoolName', 'keywords'].forEach(id => $(id).addEventListener('input', saveForm));
document.querySelectorAll('input[name="mode"]').forEach(r => r.addEventListener('change', saveForm));
['minDelay', 'maxDelay', 'maxPages', 'dailyCap'].forEach(id => $(id).addEventListener('change', async () => {
  const s = readSettingsForm();
  fillSettingsForm(s);
  await set({ settings: s });
  await refresh();
}));

$('start').addEventListener('click', async () => {
  const schoolId = $('schoolId').value.trim();
  if (!/^\d+$/.test(schoolId)) return say('Enter the numeric LinkedIn school ID first (or click "Use this tab").');
  const mode = document.querySelector('input[name="mode"]:checked').value;
  const keywords = mode === 'all' ? [''] : [...new Set($('keywords').value.split('\n').map(k => k.trim()).filter(Boolean))];
  if (!keywords.length) return say('Add at least one keyword, or choose "Everyone from this college".');

  const settings = readSettingsForm();
  const { s, pagesToday } = await refresh();
  if (pagesToday >= s.dailyCap) return say(`The daily limit of ${s.dailyCap} pages is used up. Try again tomorrow.`);

  const job = {
    id: Math.random().toString(36).slice(2, 10), running: true, status: 'running', message: '',
    queue: keywords.map(keyword => ({ keyword, schoolId })), index: 0, page: 1, pagesDone: 0,
    startedAt: new Date().toISOString(), log: [],
  };
  await set({ job, settings });
  await saveForm();
  await openJobPage(job);
  window.close();
});

$('resume').addEventListener('click', async () => {
  const { job, s, pagesToday } = await refresh();
  if (!job) return;
  if (pagesToday >= s.dailyCap) return say(`The daily limit of ${s.dailyCap} pages is used up. Try again tomorrow.`);
  Object.assign(job, { running: true, status: 'running', message: '' });
  await set({ job });
  await openJobPage(job);
  window.close();
});

$('stop').addEventListener('click', async () => {
  const { job } = await get('job');
  if (job) {
    Object.assign(job, { running: false, status: 'stopped', message: 'Stopped by you. Progress is saved: use Resume.' });
    await set({ job });
  }
  await refresh();
});

$('export').addEventListener('click', async () => {
  const { people = {} } = await get('people');
  const list = Object.values(people);
  if (!list.length) return say('Nothing saved yet.');
  const name = ($('schoolName').value.trim() || $('schoolId').value.trim() || 'college').replace(/[^\w-]+/g, '_');
  const blob = new Blob([ASE.toCsv(list)], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `alumni_${name}_${ASE.today()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  say(`Exported ${list.length} people.`, true);
});

let clearArmed = false;
$('clear').addEventListener('click', async () => {
  const { people = {} } = await get('people');
  const n = Object.keys(people).length;
  if (!clearArmed) {
    clearArmed = true;
    $('clear').textContent = `Click again to delete ${n} saved people`;
    setTimeout(() => { clearArmed = false; $('clear').textContent = 'Clear saved data'; }, 4000);
    return;
  }
  await chrome.storage.local.remove(['people', 'job']);
  clearArmed = false;
  $('clear').textContent = 'Clear saved data';
  say('Saved data cleared.', true);
  await refresh();
});

chrome.storage.onChanged.addListener(() => { refresh(); });
init();

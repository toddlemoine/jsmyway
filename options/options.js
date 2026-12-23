import { loadSettings, saveSettings, loadSession, clearSession, parseSettings, SETTINGS_KEY, SESSION_KEY } from '../src/storage.js';
import { addHost, removeHost, addRule, setRulePolicy, removeRule, inactiveNote } from './model.js';

const MODES = [
  ['allowlist', 'Allowlist', 'JS is off everywhere except sites you list.'],
  ['blocklist', 'Blocklist', 'JS is on everywhere except sites you list.'],
  ['custom', 'Custom', 'Set allow or block per site; everything else follows a default you choose.'],
];
const LIST_KEY = { allowlist: 'allowlist', blocklist: 'blocklist' };

const $ = (id) => document.getElementById(id);
let settings;

/** Saves a changed copy. Storage's onChanged event re-renders. */
async function update(change) {
  settings = { ...settings, ...change };
  await saveSettings(settings);
  render();
}

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

function renderModes() {
  $('mode-cards').replaceChildren(...MODES.map(([mode, title, text]) => {
    const input = el('input', { type: 'radio', name: 'mode', value: mode, checked: settings.mode === mode });
    input.addEventListener('change', () => update({ mode }));
    return el('label', { className: 'card' }, input, el('strong', {}, title), el('span', {}, text));
  }));
}

function siteRow(host, ...controls) {
  const remove = el('button', { type: 'button', textContent: 'Remove' });
  remove.setAttribute('aria-label', `Remove ${host}`);
  return { remove, li: el('li', {}, el('span', { className: 'host', textContent: host }), ...controls, remove) };
}

function renderSites() {
  const custom = settings.mode === 'custom';
  $('custom-default').hidden = !custom;
  $('custom-default-select').value = settings.customDefault;
  $('add-policy').hidden = !custom;
  const rows = [];
  if (custom) {
    for (const r of settings.rules) {
      const select = el('select', {}, el('option', { value: 'allow', textContent: 'Allow' }), el('option', { value: 'block', textContent: 'Block' }));
      select.value = r.policy;
      select.setAttribute('aria-label', `Policy for ${r.host}`);
      select.addEventListener('change', () => update({ rules: setRulePolicy(settings.rules, r.host, select.value) }));
      const { li, remove } = siteRow(r.host, select);
      remove.addEventListener('click', () => update({ rules: removeRule(settings.rules, r.host) }));
      rows.push(li);
    }
  } else {
    const key = LIST_KEY[settings.mode];
    for (const host of settings[key]) {
      const { li, remove } = siteRow(host);
      remove.addEventListener('click', () => update({ [key]: removeHost(settings[key], host) }));
      rows.push(li);
    }
  }
  $('site-list').replaceChildren(...rows);
  $('empty').hidden = rows.length > 0;
  const notes = MODES.map(([m]) => m).filter((m) => m !== settings.mode).map((m) => inactiveNote(settings, m)).filter(Boolean);
  $('inactive').replaceChildren(...notes.map((n) => el('li', { textContent: n })));
}

function renderOptions() {
  for (const k of ['subframes', 'sessionScope']) $(`opt-${k}`).value = settings.options[k];
  for (const k of ['showNoscript', 'autoReload']) $(`opt-${k}`).checked = settings.options[k];
}

async function renderSession() {
  const session = await loadSession();
  const hosts = Object.keys(session.sites);
  const tabs = Object.keys(session.tabs).length;
  $('session-summary').textContent = hosts.length || tabs
    ? `${hosts.length} ${hosts.length === 1 ? 'site' : 'sites'} and ${tabs} ${tabs === 1 ? 'tab' : 'tabs'} allowed for this session.`
    : 'Nothing is allowed for this session.';
  $('session-sites').replaceChildren(...hosts.map((h) => el('li', {}, el('span', { className: 'host', textContent: h }))));
  $('clear-session').disabled = !hosts.length && !tabs;
}

function render() {
  renderModes();
  renderSites();
  renderOptions();
  renderSession();
}

function showError(id, message) {
  $(id).textContent = message ?? '';
  $(id).hidden = !message;
}

$('add-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('add-input').value;
  let change, error;
  if (settings.mode === 'custom') {
    const r = addRule(settings.rules, input, $('add-policy').value);
    change = { rules: r.rules }; error = r.error;
  } else {
    const key = LIST_KEY[settings.mode];
    const r = addHost(settings[key], input);
    change = { [key]: r.list }; error = r.error;
  }
  showError('add-error', error);
  if (error) return;
  $('add-input').value = '';
  await update(change);
});
$('add-input').addEventListener('input', () => showError('add-error', null));

$('custom-default-select').addEventListener('change', (e) => update({ customDefault: e.target.value }));
for (const k of ['subframes', 'sessionScope']) {
  $(`opt-${k}`).addEventListener('change', (e) => update({ options: { ...settings.options, [k]: e.target.value } }));
}
for (const k of ['showNoscript', 'autoReload']) {
  $(`opt-${k}`).addEventListener('change', (e) => update({ options: { ...settings.options, [k]: e.target.checked } }));
}

$('clear-session').addEventListener('click', async () => {
  await clearSession();
  renderSession();
});

$('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: 'jsmyway-settings.json' });
  a.click();
  URL.revokeObjectURL(a.href);
});

$('import').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const next = parseSettings(JSON.parse(await file.text()));
    showError('import-error', null);
    await update(next);
  } catch (err) {
    showError('import-error', `Import failed: ${err.message}`);
  }
});

browser.storage.onChanged.addListener(async (changes, area) => {
  if (area === 'local' && changes[SETTINGS_KEY]) {
    settings = await loadSettings();
    render();
  } else if (area === 'session' && changes[SESSION_KEY]) {
    renderSession();
  }
});

settings = await loadSettings();
render();

import { setPermanent } from '../src/resolve.js';
import { loadSettings, saveSettings, loadSession, allowForSession, revokeSession } from '../src/storage.js';
import { buildView } from './describe.js';

const $ = (id) => document.getElementById(id);

const BUTTONS = {
  'session-allow': { text: 'Allow for this session', primary: true },
  'session-revoke': { text: 'Revoke session allow' },
  'always-allow': { text: 'Always allow' },
  'always-block': { text: 'Always block' },
};

async function currentTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function perform(action, tab, host) {
  const settings = await loadSettings();
  switch (action) {
    case 'session-allow':
      return allowForSession(host, tab.id, settings);
    case 'session-revoke':
      return revokeSession(host, tab.id);
    case 'always-allow':
    case 'always-block': {
      const policy = action === 'always-allow' ? 'allow' : 'block';
      await saveSettings(setPermanent(settings, host, policy));
      if (policy === 'block') await revokeSession(host, tab.id);
    }
  }
}

function button(text, { primary = false, onClick }) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  if (primary) b.className = 'primary';
  b.addEventListener('click', onClick);
  return b;
}

async function render(tab, { needsReload = false } = {}) {
  const settings = await loadSettings();
  const session = await loadSession();
  const view = buildView(tab.url ?? '', settings, session, tab.id);
  const actions = $('actions');
  actions.replaceChildren();
  $('reason').textContent = view.sentence;
  if (!view.supported) {
    $('host').textContent = 'This page';
    $('state').hidden = true;
    $('mode').textContent = '';
    return;
  }
  $('host').textContent = view.host;
  const state = $('state');
  state.hidden = false;
  state.dataset.policy = view.policy;
  $('icon').textContent = view.policy === 'allow' ? '\u2713' : '\u2715';
  $('label').textContent = view.stateLabel;
  $('mode').textContent = view.modeLabel;

  for (const action of view.actions) {
    const { text, primary } = BUTTONS[action];
    actions.append(
      button(text, {
        primary,
        onClick: async (e) => {
          e.currentTarget.disabled = true;
          await perform(action, tab, view.host);
          if (settings.options.autoReload) {
            await browser.tabs.reload(tab.id);
            await render(tab);
          } else {
            await render(tab, { needsReload: true });
          }
        },
      }),
    );
  }
  if (needsReload) {
    actions.append(button('Reload to apply', { primary: true, onClick: () => browser.tabs.reload(tab.id).then(() => window.close()) }));
  }
}

$('options').addEventListener('click', (e) => {
  e.preventDefault();
  browser.runtime.openOptionsPage();
  window.close();
});

currentTab().then((tab) => render(tab));

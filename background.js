import { resolve, hostOf } from './src/resolve.js';
import {
  SETTINGS_KEY, SESSION_KEY, DEFAULT_SETTINGS, parseSettings, loadSettings, loadSession, saveSession, allowForSession, revokeSession,
} from './src/storage.js';
import { decisionUrl } from './frame.js';

let settings = DEFAULT_SETTINGS;
let session = { sites: {}, tabs: {} };
const ready = Promise.all([loadSettings(), loadSession()]).then(([s, ss]) => {
  settings = s;
  session = ss;
});

const CSP = { name: 'Content-Security-Policy', value: "script-src 'none'" };

function describe(reason) {
  switch (reason.kind) {
    case 'session-site': return `allowed this session (${reason.host})`;
    case 'session-tab': return 'allowed this session (this tab)';
    case 'rule': return `rule for ${reason.host}`;
    case 'default': return `${reason.mode} default`;
    default: return 'not a web page';
  }
}

function setBadge(tabId, url) {
  const { policy, reason } = resolve(url, settings, session, tabId);
  const blocked = policy === 'block';
  const title = `JS My Way: JavaScript ${blocked ? 'blocked' : 'allowed'}, ${describe(reason)}`;
  browser.action.setBadgeText({ tabId, text: blocked ? 'off' : '' }).catch(() => {});
  if (blocked) browser.action.setBadgeBackgroundColor({ tabId, color: '#c0392b' }).catch(() => {});
  browser.action.setTitle({ tabId, title }).catch(() => {});
}

async function refreshAllBadges() {
  for (const tab of await browser.tabs.query({})) if (tab.url) setBadge(tab.id, tab.url);
}

browser.storage.onChanged.addListener(async (changes, area) => {
  await ready;
  if (area === 'local' && changes[SETTINGS_KEY]) settings = parseSettings(changes[SETTINGS_KEY].newValue);
  else if (area === 'session' && changes[SESSION_KEY]) {
    const v = changes[SESSION_KEY].newValue ?? {};
    session = { sites: v.sites ?? {}, tabs: v.tabs ?? {} };
  } else return;
  refreshAllBadges();
});

browser.webRequest.onHeadersReceived.addListener(
  async (details) => {
    await ready;
    const isTop = details.type === 'main_frame';
    let topUrl;
    if (!isTop && settings.options.subframes === 'inherit') {
      topUrl = details.frameAncestors?.at(-1)?.url ?? (await browser.tabs.get(details.tabId).catch(() => null))?.url;
    }
    const url = decisionUrl(settings.options.subframes, isTop, details.url, topUrl);
    const { policy } = resolve(url, settings, session, details.tabId);
    if (isTop) setBadge(details.tabId, details.url);
    if (policy !== 'block') return {};
    return { responseHeaders: [...details.responseHeaders, CSP] };
  },
  { urls: ['<all_urls>'], types: ['main_frame', 'sub_frame'] },
  ['blocking', 'responseHeaders'],
);

browser.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (!changeInfo.url && changeInfo.status !== 'complete') return;
  await ready;
  if (tab.url) setBadge(tabId, tab.url);
});

browser.tabs.onRemoved.addListener(async (tabId) => {
  await ready;
  if (!session.tabs[String(tabId)]) return;
  const s = await loadSession();
  delete s.tabs[String(tabId)];
  await saveSession(s);
});

browser.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-session') return;
  await ready;
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  const host = tab?.url && hostOf(tab.url);
  if (!host) return;
  const { policy, reason } = resolve(tab.url, settings, session, tab.id);
  if (policy === 'block') await allowForSession(host, tab.id, settings);
  else if (reason.kind === 'session-site' || reason.kind === 'session-tab') await revokeSession(host, tab.id);
  else return;
  session = await loadSession();
  if (settings.options.autoReload) browser.tabs.reload(tab.id);
});

browser.runtime.onMessage.addListener(async (msg, sender) => {
  if (msg?.type !== 'noscript-query') return undefined;
  await ready;
  if (!settings.options.showNoscript || !sender.url) return false;
  const url = decisionUrl(settings.options.subframes, sender.frameId === 0, sender.url, sender.tab?.url);
  return resolve(url, settings, session, sender.tab?.id).policy === 'block';
});

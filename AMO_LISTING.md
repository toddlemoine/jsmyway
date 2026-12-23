# AMO listing text

Paste these into the addons.mozilla.org submission form. Keep them in step with the code, because Mozilla requires the listing to describe what the add-on changes.

## Summary

Turn JavaScript off per site with an allowlist, blocklist, or custom rules. Allow it for the session in one click.

## Description

JS My Way decides, site by site, whether JavaScript runs.

Choose one of three modes:
- Allowlist: JavaScript is off everywhere except the sites you list.
- Blocklist: JavaScript is on everywhere except the sites you list.
- Custom: set allow or block for each site, and pick a default for every other site.

On a blocked site, click "Allow for this session" in the toolbar popup or press Alt+Shift+J. The allowance ends when Firefox closes. It can cover the whole site or only the current tab.

What this add-on changes on web pages:
- On sites where JavaScript is blocked, it adds a "Content-Security-Policy: script-src 'none'" response header to the page and its embedded frames. The site's own security headers are left in place, so the page only becomes stricter.
- On those blocked pages, it shows the content of <noscript> elements. Sites put no-JavaScript fallback content there, and Firefox would otherwise keep it hidden. You can turn this off in the options. Script and meta-refresh elements inside <noscript> are never inserted.
- Sites where JavaScript is allowed are not changed.

Privacy: JS My Way collects no data and makes no network requests. Your site lists and settings stay in Firefox's local extension storage. Session allowances are kept in session storage and are cleared when Firefox closes.

Questions or problems? Open an issue at https://github.com/toddlemoine/jsmyway/issues

## Support

- Support site (AMO form field): https://github.com/toddlemoine/jsmyway/issues
- Homepage: https://github.com/toddlemoine/jsmyway (also set as `homepage_url` in the manifest)

## Permissions, and why each is needed

- Access your data for all websites (`<all_urls>`): the add-on must see each page's address to decide whether that site is blocked, and must add the header to blocked pages on any site you list.
- webRequest and webRequestBlocking: used only to add the Content-Security-Policy header to the response of blocked pages and frames, before the page starts loading. No request is redirected, cancelled, or read beyond its URL and headers.
- storage: keeps your mode, site lists, and settings.

## Notes for reviewers

- The source is plain, unbundled JavaScript with no build step and no remote code.
- The header is added in `background.js`, in the `webRequest.onHeadersReceived` listener. Response headers are only appended to, never removed or relaxed.
- The `<noscript>` reveal is `noscript.js`. It parses the element's text with DOMParser, skips SCRIPT and META nodes, and inserts the result with importNode. It runs only when the background confirms that the frame is blocked.
- Unit tests: `npm test`. Browser test in headless Firefox: `uv run test/smoke/smoke.py`.

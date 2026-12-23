# JS My Way

A Firefox extension that controls, per site, whether JavaScript runs.

## Modes

- **Allowlist**: JavaScript is off everywhere except the sites you list.
- **Blocklist**: JavaScript is on everywhere except the sites you list.
- **Custom**: you set allow or block for each site, and a default covers every other site.

Each mode keeps its own list, so switching modes loses nothing. An entry such as `example.com` also covers its subdomains, and the most specific entry wins.

## Session allow

On a blocked site, open the toolbar popup and click **Allow for this session**, or press Alt+Shift+J. The allowance lasts until Firefox closes. In the options you can set it to cover the whole site or only the current tab.

## How it works

For each blocked document (top-level page or embedded frame), the extension adds a `Content-Security-Policy: script-src 'none'` response header. The site's own CSP is left in place, and the browser enforces both. Because the browser sees scripting as enabled, `<noscript>` content would stay hidden, so a content script reveals it (this can be turned off). Embedded frames follow the top-level page's decision by default.

## Development

    npm test                      # resolver and view-model unit tests (node --test)
    npx web-ext lint              # manifest and source lint
    uv run test/smoke/smoke.py    # loads the extension into real headless Firefox and checks every mode
    npx web-ext run               # try it in a temporary Firefox profile

To load it by hand, open `about:debugging`, choose This Firefox, then Load Temporary Add-on, and select `manifest.json`.

## Support

Report problems or ask questions in [GitHub issues](https://github.com/toddlemoine/jsmyway/issues).

## License

MIT. See [LICENSE](LICENSE).

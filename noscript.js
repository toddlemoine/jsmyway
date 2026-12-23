// Blocked pages run with scripting "enabled" in the parser, so <noscript> content stays inert text. Reveal it.
browser.runtime.sendMessage({ type: 'noscript-query' }).then((blocked) => {
  if (!blocked) return;
  for (const el of document.querySelectorAll('noscript')) {
    const doc = new DOMParser().parseFromString(`<body>${el.textContent}</body>`, 'text/html');
    // A <meta http-equiv=refresh> in noscript would redirect to the site's no-JS page; scripts are never inserted.
    for (const n of doc.body.querySelectorAll('meta, script')) n.remove();
    el.replaceWith(...[...doc.body.childNodes].map((n) => document.importNode(n, true)));
  }
}).catch(() => {});

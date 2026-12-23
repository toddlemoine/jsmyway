// Blocked pages run with scripting "enabled" in the parser, so <noscript> content stays inert text. Reveal it.
browser.runtime.sendMessage({ type: 'noscript-query' }).then((blocked) => {
  if (!blocked) return;
  for (const el of document.querySelectorAll('noscript')) {
    const doc = new DOMParser().parseFromString(`<body>${el.textContent}</body>`, 'text/html');
    const nodes = [...doc.body.childNodes].filter((n) => !['META', 'SCRIPT'].includes(n.nodeName));
    el.replaceWith(...nodes.map((n) => document.importNode(n, true)));
  }
}).catch(() => {});

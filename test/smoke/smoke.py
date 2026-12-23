# /// script
# dependencies = ["selenium>=4.20"]
# ///
"""Loads the extension into real Firefox and checks that JS is blocked and allowed as configured.

Run: uv run test/smoke/smoke.py   (FIREFOX=/path/to/firefox to override the binary)
"""
import functools
import http.server
import json
import os
import pathlib
import threading
import time

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.service import Service

ROOT = pathlib.Path(__file__).resolve().parents[2]
FIXTURES = pathlib.Path(__file__).parent / "fixtures"
UUID = "6b1f3c1e-0000-4000-8000-00000000a11a"
EXT = f"moz-extension://{UUID}"
FIREFOX = os.environ.get("FIREFOX", str(pathlib.Path.home() / "Applications/Firefox.app/Contents/MacOS/firefox"))


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        # page.html embeds frame.html from the *other* hostname, so the frame is a different site.
        if self.path.startswith("/page.html"):
            port = self.server.server_address[1]
            body = (FIXTURES / "page.html").read_text().replace("FRAME_SRC", f"http://127.0.0.1:{port}/frame.html")
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(body.encode())
        else:
            super().do_GET()


def main():
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=FIXTURES))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    page = f"http://localhost:{server.server_address[1]}/page.html"

    opts = Options()
    opts.binary_location = FIREFOX
    opts.add_argument("-headless")
    opts.set_preference("extensions.webextensions.uuids", json.dumps({"jsmyway@local": UUID}))
    driver = webdriver.Firefox(options=opts, service=Service(service_args=["--allow-system-access"]))
    failures = []

    def open_ext_tab(path):
        """WebDriver refuses to navigate to moz-extension: URLs, so open them from the chrome context."""
        before = set(driver.window_handles)
        with driver.context(driver.CONTEXT_CHROME):
            driver.execute_script(
                "gBrowser.selectedTab = gBrowser.addTab(arguments[0],"
                " {triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal()});",
                f"{EXT}/{path}",
            )
        handle = (set(driver.window_handles) - before).pop()
        driver.switch_to.window(handle)
        time.sleep(0.5)
        return handle

    ext_tab = None

    def store(area, key, value):
        page_tab = driver.current_window_handle
        driver.switch_to.window(ext_tab)
        driver.execute_async_script(
            "const [area, key, value, done] = arguments;"
            "browser.storage[area].set({[key]: value}).then(() => done());",
            area, key, value,
        )
        driver.switch_to.window(page_tab)
        time.sleep(0.3)  # let the background's storage.onChanged run

    def settings(**over):
        base = {"mode": "blocklist", "allowlist": [], "blocklist": [], "rules": [], "customDefault": "allow",
                "options": {"subframes": "inherit", "showNoscript": True, "sessionScope": "site", "autoReload": True}}
        opt = over.pop("options", {})
        base.update(over)
        base["options"].update(opt)
        store("local", "settings", base)

    def observe():
        driver.get(page)
        time.sleep(0.5)
        top = driver.title
        noscript_shown = bool(driver.find_elements(By.ID, "ns"))
        if driver.find_elements(By.CSS_SELECTOR, "#nss, #nsm"):
            failures.append("noscript reveal inserted a script or meta element")
        driver.switch_to.frame(driver.find_element(By.ID, "f"))
        frame = driver.execute_script("return document.title")  # driver.title is always the top page's
        driver.switch_to.default_content()
        return {"top": top == "js-ran", "frame": frame == "frame-js-ran", "noscript": noscript_shown}

    def check(name, expected):
        got = observe()
        status = "ok  " if got == expected else "FAIL"
        if got != expected:
            failures.append(name)
        print(f"{status} {name}: {got}")

    try:
        driver.install_addon(str(ROOT), temporary=True)  # noqa: deprecated alias still works
        time.sleep(1)
        page_tab = driver.current_window_handle
        ext_tab = open_ext_tab("options/options.html")
        driver.switch_to.window(page_tab)
        store("session", "session", {"sites": {}, "tabs": {}})

        settings(mode="blocklist")
        check("blocklist, unlisted site runs JS", {"top": True, "frame": True, "noscript": False})
        settings(mode="blocklist", blocklist=["localhost"])
        check("blocklist, listed site blocked; frame inherits", {"top": False, "frame": False, "noscript": True})
        settings(mode="blocklist", blocklist=["localhost"], options={"subframes": "own"})
        check("subframes=own, other-site frame runs", {"top": False, "frame": True, "noscript": True})
        settings(mode="blocklist", blocklist=["localhost"], options={"showNoscript": False})
        check("showNoscript off keeps <noscript> hidden", {"top": False, "frame": False, "noscript": False})

        settings(mode="allowlist")
        check("allowlist, unlisted site blocked", {"top": False, "frame": False, "noscript": True})
        settings(mode="allowlist", allowlist=["localhost"])
        check("allowlist, listed site runs JS", {"top": True, "frame": True, "noscript": False})

        settings(mode="custom", customDefault="block", rules=[{"host": "localhost", "policy": "allow"}])
        check("custom, allow rule beats block default", {"top": True, "frame": True, "noscript": False})
        settings(mode="custom", customDefault="allow", rules=[{"host": "localhost", "policy": "block"}])
        check("custom, block rule beats allow default", {"top": False, "frame": False, "noscript": True})

        store("session", "session", {"sites": {"localhost": True}, "tabs": {}})
        check("session allow overrides block", {"top": True, "frame": True, "noscript": False})
        check("session allow survives reload", {"top": True, "frame": True, "noscript": False})
        store("session", "session", {"sites": {}, "tabs": {}})
        check("cleared session blocks again", {"top": False, "frame": False, "noscript": True})

        # The UI pages must render without throwing.
        for path in ("popup/popup.html", "options/options.html"):
            open_ext_tab(path)
            text = driver.find_element(By.TAG_NAME, "body").text
            ok = len(text) > 20
            print(f"{'ok  ' if ok else 'FAIL'} {path} renders: {text[:80]!r}")
            if not ok:
                failures.append(path)
    finally:
        driver.quit()
        server.shutdown()

    print(f"\n{len(failures)} failure(s)" + (f": {failures}" if failures else ""))
    raise SystemExit(1 if failures else 0)


if __name__ == "__main__":
    main()

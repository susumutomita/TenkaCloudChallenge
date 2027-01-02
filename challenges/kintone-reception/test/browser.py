"""Run from the problem directory with PYTHONPATH=."""
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from local import Preview, ThreadingHTTPServer


def play(page, url, lang, width):
    def click(key):
        page.locator(f'[data-action="{key}"]').click()

    def change(group, field):
        click("settings")
        click(group)
        page.locator("#" + field).click()
        click("save")

    page.goto(url)
    cards = page.locator("article")
    done = page.locator(".ok")
    expect(cards).to_have_count(4)
    assert cards.first.bounding_box()["y"] + cards.first.bounding_box()["height"] < 800
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.screenshot(path=f"evidence/{lang}-{width}.png", full_page=True)
    expect(page.locator("table").first).to_contain_text("090-0000-0001")
    click("settings")
    expect(page.locator('[data-action="publish"]')).to_be_disabled()
    click("record")
    page.locator("#special").click()
    click("settings")
    expect(page.locator('[data-action="publish"]')).to_be_disabled()
    click("list")
    steps = [("record", "special"), ("field", "name"), ("app", "delete"), ("field", "phone")]
    for i, step in enumerate(steps):
        change(*step)
        click("list")
        expect(done).to_have_count(i)
        click("settings")
        click("publish")
        expect(done).to_have_count(i + 1)
    expect(page.locator(".lesson")).to_be_visible()
    expect(page.locator("table").first.locator("tbody tr")).to_have_count(2)
    expect(page.locator("table").first).not_to_contain_text("090-")
    expect(page.locator("table").last.locator("tbody tr")).to_have_count(3)
    for i, step in enumerate(steps):
        change(*step)
        click("publish")
        expect(done).to_have_count(3 - i)
    change("field", "name")
    click("publish")
    expect(done).to_have_count(1)
    for field, ja, en in [("open", "受付が始められない", "desk can’t open"),
                          ("edit", "受付が進まない", "line stops moving")]:
        change("app", field)
        click("publish")
        expect(cards.nth(1)).to_contain_text(ja if lang == "ja" else en)
        change("app", field)
        click("publish")
        expect(done).to_have_count(1)
    page.route("**/observe", lambda route: route.abort(), times=1)
    click("reset")
    expect(page.locator('[data-action="retry"]')).to_be_visible()
    expect(cards).to_have_count(0)
    expect(page.locator("table")).to_have_count(0)
    click("retry")
    expect(cards).to_have_count(4)
    expect(done).to_have_count(0)
    page.close()


with ThreadingHTTPServer(("127.0.0.1", 0), Preview) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=which("chromium"))
    for lang in ["ja", "en"]:
        for width in [1280, 390]:
            page = browser.new_page(locale=lang, viewport=dict(width=width, height=800))
            play(page, f"http://127.0.0.1:{server.server_port}/", lang, width)
    browser.close()
    server.shutdown()

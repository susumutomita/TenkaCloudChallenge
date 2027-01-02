"""Playwright serves two exact synthetic pages in memory. No tenant or network."""
from dataclasses import replace
from pathlib import Path
from json import loads
from host.roles import RoleJudge
from infra.handlers import Grant, Judge
from test.internal import Context
from test.storage import SCOPE
from shutil import which

from playwright.sync_api import expect, sync_playwright

from test.customization import verified_panel
from observations import App
from test.role_fixture import Fixture, OWNER, IDS, desk

ORIGIN = "http://127.0.0.1:8092"
LIST = ORIGIN + "/k/42/"
SETTINGS = ORIGIN + "/k/admin/app/settings?app=42"


def run(browser, lang, width, *, checkpoint=None, observed=None, answer=None):
    panel_source = verified_panel(checkpoint).decode("utf-8")
    page = browser.new_page(locale="en" if lang == "ja" else "ja",
                            viewport={"width": width, "height": 800}, service_workers="block")
    unexpected = []
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def route(req):
        url = req.request.url
        if url == LIST:
            req.fulfill(content_type="text/html; charset=utf-8", body=Path(__file__).with_name("host.html").read_text())
        elif url == SETTINGS:
            req.fulfill(content_type="text/html", body="<h1>Mock app settings</h1>")
        else:
            unexpected.append(url)
            req.abort()

    page.route("**/*", route)
    if checkpoint:
        app = App.from_report(observed)
        if (app.owner.team != OWNER.team or app.app_id != str(OWNER.app)
                or tuple(observed["ids"]) != IDS):
            raise ValueError("unexpected mock identity")
        fixture = Fixture(revision=observed["publishedRevision"], roster=app.roster(observed))
    else:
        fixture = Fixture()
    base = fixture.current.revision
    fixture.service = RoleJudge(OWNER, IDS, fixture.reads, answer=answer)
    context = Context(SCOPE, SCOPE.physical_id())
    grant = Grant(OWNER, SCOPE.stack, "judge", 100)
    handler = Judge(fixture.service, SCOPE.stack, lambda ctx: grant if ctx is context else None,
                    lambda: fixture.current.identity, lambda: 1)

    def read():
        result = handler({"operation": "judge"}, context)
        return loads(result["body"])
    page.expose_function("readPublished", read)
    assert "phrase" not in read()

    def load():
        page.evaluate("([lang,mobile]) => initHost(lang,mobile)", [lang, width == 390])
        page.evaluate("""() => {
          window.mode = 'normal';
          window.readReceptionFixture = async () => {
            if (mode === 'pause') return new Promise(resolve => window.release = resolve);
            if (mode === 'fail') throw Error('unavailable');
            const value = await readPublished();
            if (mode === 'foreign') value.identity.team = 'other';
            if (mode === 'invalid') value.desk[0][2] = '<b>invalid</b>';
            return value;
          }
        }""")
        for _ in range(2):
            page.add_script_tag(content=panel_source)
        assert page.evaluate("show()")

    page.goto(LIST)
    load()
    panel = page.locator("[data-reception]")
    cards = panel.locator("article")
    todo = panel.locator('[data-action="read"]')
    expect(cards).to_have_count(4)
    expect(panel.locator("h1")).to_have_text("このままだと、こうなります" if lang == "ja"
                                               else "Here’s what could happen")
    assert cards.first.bounding_box()["y"] + cards.first.bounding_box()["height"] < 800
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.evaluate("list.outerHTML === original && list.isConnected && other.isConnected")
    expect(panel.locator("table tbody tr")).to_have_count(3)
    expect(panel.locator("input,form,code")).to_have_count(0)
    if checkpoint is None:
        page.screenshot(path=f"evidence/host-{lang}-{width}.png", full_page=True)
    page.evaluate("mode = 'pause'")
    todo.click()
    expect(panel.locator("main")).to_have_text("確かめています…" if lang == "ja" else "Checking…")
    expect(cards).to_have_count(0)
    assert page.evaluate("mode = 'normal'; show()")
    expect(cards).to_have_count(4)
    page.evaluate("release(null)")
    expect(panel).to_have_count(1)
    if lang == "en" and width == 390:
        page.evaluate("mode = 'pause'")
        todo.click()
        expect(panel.locator("h2")).to_have_text("Unable to check right now", timeout=8500)
        expect(panel.locator("article,table,code")).to_have_count(0)
        page.evaluate("release(null)")
    for mode in ("fail", "foreign", "invalid"):
        page.evaluate("mode => window.mode = mode", mode)
        todo.click()
        expect(panel.locator("h2")).to_have_text("いま確かめられませんでした" if lang == "ja"
                                                 else "Unable to check right now")
        expect(panel.locator("article,table,code")).to_have_count(0)
        page.evaluate("mode = 'normal'")
        todo.click()
        expect(cards).to_have_count(4)
    assert page.evaluate("user.code = 'other'; show()")
    expect(panel).to_have_count(0)
    assert page.evaluate("user.code = 'organizer'; appId = 43; show()")
    expect(panel).to_have_count(0)
    assert page.evaluate("appId = 42; show()")
    panel.locator('[data-action="settings"]').click()
    expect(page).to_have_url(SETTINGS)
    expect(page.locator("h1")).to_have_text("Mock app settings")
    # Saving alone leaves all four original incidents. Only the synthetic
    # coordinator can switch the observed publication.
    fixture.draft = desk(replace(fixture.current, stage="draft"), (True,) * 4)
    assert "phrase" not in fixture.service.response(OWNER)
    page.go_back()
    load()
    expect(cards).to_have_count(4)
    expect(panel.locator(".ok")).to_have_count(0)
    panel.locator('[data-action="settings"]').click()
    expect(page).to_have_url(SETTINGS)
    fixture.show_publication(base + 1, (True,) * 4)
    assert "phrase" in fixture.service.response(OWNER)
    assert "phrase" not in fixture.service.panel(OWNER)
    page.go_back()
    load()
    expect(panel.locator(".ok")).to_have_count(4)
    code = panel.locator("code").inner_text()
    assert code == read()["phrase"] and code not in panel_source
    assert answer is None or code == answer
    expect(panel.locator("table tbody tr")).to_have_count(2)
    expect(panel.locator("table")).not_to_contain_text("090-")
    original = fixture.admin
    fixture.admin = replace(original, rows=original.rows[:-1])
    todo.click()
    expect(panel.locator("article,table,code")).to_have_count(0)
    expect(todo).to_be_visible()
    assert fixture.service.response(OWNER) is None
    fixture.admin = original
    fixture.show_publication(base, (False,) * 4)
    todo.click()
    expect(panel.locator("article,table,code")).to_have_count(0)
    expect(todo).to_be_visible()
    fixture.show_publication(base + 2, (False,) * 4)
    todo.click()
    expect(cards).to_have_count(4)
    expect(panel.locator(".ok")).to_have_count(0)
    assert page.evaluate("list.outerHTML === original && list.isConnected && other.isConnected")
    assert not unexpected and not errors, (unexpected, errors)
    page.close()
    print(checkpoint or "generated", lang, width, "passed")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which("chromium"))
        for lang in ("ja", "en"):
            for width in (1280, 390):
                run(browser, lang, width)
        browser.close()

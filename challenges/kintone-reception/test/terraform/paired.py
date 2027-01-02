"""Run from the private overlay directory alongside TestReceptionBrowser."""
from dataclasses import replace
import json
from pathlib import Path
from shutil import which
from threading import Thread
from time import monotonic, sleep

from playwright.sync_api import expect, sync_playwright

from game import deploy
from judge import Guest, ROSTER
from lifecycle import Identity, remove, removal_result, release
from local import TeamServer


class Fixture(TeamServer):
    """One fixed TLS fake's observations. Control stays outside the public handler."""
    def __init__(self, team):
        self.team = team
        self.stage = "created"
        data = self.read(self.stage)
        self.owner = self.identity(data)
        self.app_id = data["app_id"]
        super().__init__(game=deploy(self.owner, self.roster(data)))
        Thread(target=self.serve_forever, daemon=True).start()

    def read(self, stage):
        path = Path(f"{self.team}-{stage}.json")
        deadline = monotonic() + 20
        while not path.exists():
            if monotonic() > deadline:
                raise TimeoutError(path)
            sleep(0.025)
        return json.loads(path.read_text())

    def identity(self, data):
        return Identity(self.team, data["origin"], data["creator"], data["id"],
                        data["default_thread_id"])

    def roster(self, data):
        if (self.identity(data) != self.owner or data["app_id"] != self.app_id
                or not data["space"] or not data["app"] or data["instances"] != 2
                or len(set(data["ids"])) != len(data["rows"])):
            raise ValueError("unconfirmed app")
        guests = []
        for row in data["rows"]:
            category = row["category"]["Value"]
            if category not in ("Guest", "Surprise") or row["tags"]["Value"] != []:
                raise ValueError("unexpected record")
            guests.append(Guest(row["title"]["Value"].lower(), row["phone"]["Value"],
                                category == "Surprise"))
        if tuple(guests) != ROSTER:
            raise ValueError("changed roster")
        return tuple(guests)

    def observe(self, data):
        if not self.game.state.app:
            return super().observe(data)
        if (isinstance(data, dict) and data.get("action") == "reset"
                and data.get("revision") == self.game.revision and data.get("value") is None
                and self.stage == "created"):
            # Release exactly one pre-scheduled reset; the Go fixture owns apply.
            Path(self.team + "-reset").touch()
            self.stage = "restored"
        report = self.read(self.stage)
        if self.stage == "restored" and report["updates"] != 1:
            return None
        self.game = replace(self.game, roster=self.roster(report))
        return super().observe(data)

    def cleanup(self, *, retry=False):
        with self.lock:
            state = remove(self.game.state)
            assert state.phase == "removing"
            Path(self.team + ("-retry" if retry else "-remove")).touch()
            if self.team == "blue" and not retry:
                for attempt in range(1, 5):
                    data = self.read("failed" + str(attempt))
                    assert data["instances"] > 0 and data["deletes"] == attempt
                    assert data["space"] and data["app"] and len(data["rows"]) == 3
                    assert data["app_id"] == self.app_id
                    state = removal_result(state, state.generation, attempt,
                                           self.identity(data), "still_present")
                assert state.phase == "remove_failed" and state.retained
                assert self.owner.space in state.error
            else:
                data = self.read("removed")
                assert data["origin"] == self.owner.origin
                assert not data["app"] and not data["space"] and not data["rows"]
                assert data["instances"] == 0
                state = release(removal_result(state, state.generation, 1,
                                               self.owner, "confirmed_absent"))
                assert state.phase == "removed" and not state.retained
            self.game = replace(self.game, state=state)


def open_list(browser, fixture):
    page = browser.new_page(locale="ja")
    page.goto(f"http://127.0.0.1:{fixture.server_port}/")
    expect(page.locator("article")).to_have_count(4)
    rows = page.locator("table").last.locator("tbody tr")
    expect(rows).to_have_count(len(fixture.read("created")["rows"]))
    for i, guest in enumerate(fixture.game.roster):
        expect(rows.nth(i)).to_contain_text(guest.phone)
    return page


def score_and_reset(page, fixture):
    def click(action):
        page.locator(f'[data-action="{action}"]').click()

    for i, (group, field) in enumerate([("record", "special"), ("field", "name"),
                                        ("app", "delete"), ("field", "phone")]):
        click("settings")
        click(group)
        page.locator("#" + field).click()
        click("save")
        click("publish")
        expect(page.locator(".ok")).to_have_count(i + 1)
    page.locator("#answer").fill(page.locator("code").inner_text())
    click("submit")
    expect(page.locator("#answer")).to_have_count(0)
    assert fixture.game.solved and fixture.game.points == 100
    before = fixture.game.state.app
    click("reset")
    expect(page.locator(".ok")).to_have_count(0)
    expect(page.locator("article")).to_have_count(4)
    assert fixture.game.state.app != before
    assert fixture.read("restored")["updates"] == 1
    expect(page.locator("table").last.locator("tbody tr")).to_have_count(3)


def unavailable(page, message):
    expect(page.locator("h1")).to_have_text(message)
    expect(page.locator("article, table, code")).to_have_count(0)


if __name__ == "__main__":
    if not Path("overlay.json").is_file():
        raise RuntimeError("Run from the new private overlay directory")
    with sync_playwright() as pw, Fixture("blue") as blue, Fixture("green") as green:
        browser = pw.chromium.launch(executable_path=which("chromium"))
        assert blue.owner.origin != green.owner.origin
        assert blue.game.phrase != green.game.phrase
        left, right = open_list(browser, blue), open_list(browser, green)
        score_and_reset(left, blue)
        blue.cleanup()
        left.reload()
        unavailable(left, "練習環境の撤去に失敗しました")
        right.reload()
        expect(right.locator("article")).to_have_count(4)
        assert not green.game.solved and green.game.revision == 0
        score_and_reset(right, green)
        green.cleanup()
        right.reload()
        unavailable(right, "この練習環境は撤去されました")
        blue.cleanup(retry=True)
        left.locator('[data-action="read"]').click()
        unavailable(left, "この練習環境は撤去されました")
        blue.shutdown()
        green.shutdown()
        browser.close()
        print("Both browser flows and teardown checks passed.")

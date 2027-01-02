"""Run from the private overlay directory alongside TestReceptionBrowser."""
from dataclasses import replace
import json
from hashlib import sha256
from pathlib import Path
from shutil import which
from tempfile import TemporaryDirectory
from threading import Thread
from time import monotonic, sleep

from playwright.sync_api import expect, sync_playwright

from game import deploy
from test.host_browser import run as exercise_host
from test.internal import Checkpoint, Context
from infra.handlers import Invocation, Lifecycle
from infra.runtime import Dispatcher
from infra.runtime import Evidence
from infra.cleanup import End, destroy, retire_team
from test.final_sdk import FinalSDK
from infra.s3_store import S3Store, prune_history
from test.sdk_storage import SDKStorage
from test.storage import SCOPE as BASE
from observations import App
from operations import Store
from local import TeamServer


SCOPE = ("synthetic-account", "local")


class LoopbackActions:
    """Release only the fixed steps in TestReceptionBrowser. No command input."""
    def __init__(self, fixture, offset=0):
        self.offset = offset
        self.fixture = fixture
        self.scope = replace(BASE, team="tc-reception-" + fixture.team,
                             stack=BASE.stack[:-1] + {"blue": "1", "green": "2"}[fixture.team])
        self.target = sha256(repr((fixture.team, fixture.origin)).encode()).hexdigest()

    def ledger(self):
        return S3Store(SDKStorage(Path.cwd()), self.scope, self.target)

    def verify_retirement(self, expected_count):
        # Coordinator-only maintenance after the positive teardown receipt.
        store = self.ledger()
        receipt = store.read()
        count = prune_history(store, receipt)
        assert count == expected_count and prune_history(self.ledger(), receipt) == 0
        self.dispatch("delete", receipt.record.sequence, "removed")
        assert self.ledger().read() == receipt
        print(f"{self.fixture.team} pruned {count} older versions, replay receipt retained")

    def dispatch(self, operation, sequence, expected):
        # Reopen the same database for every delivery, including duplicates.
        bound = Invocation(self.scope, f"delivery-{sequence}", operation, sequence)
        event = {"operation": operation, "physicalId": self.scope.physical_id(),
                 "requestId": bound.request_id}
        receipt = None
        for _ in range(2):
            store = self.ledger()
            context = Context(self.scope, self.scope.physical_id())
            dispatcher = Dispatcher(store, self, lambda: int(monotonic()) + self.offset,
                                    context.get_remaining_time_in_millis)
            handler = Lifecycle(dispatcher, lambda ctx: bound if ctx is context else None)
            reply = handler(event, context)
            saved = "active" if expected == "pending" else expected
            snapshot = store.read()
            if receipt is not None and snapshot != receipt:
                raise AssertionError("duplicate delivery changed stored state")
            receipt = snapshot
            if reply["status"] != expected or snapshot.record.status != saved:
                raise AssertionError((operation, reply["status"]))

    def _proof(self, request, data):
        if App.from_report(data) != self.fixture.app:
            raise ValueError("wrong fixture")
        return Evidence(request, self.target, data["space"], data["app"], data["instances"],
                        len(data["rows"] or []), data["deleted"])

    def _created(self, request, stage, budget_ms):
        data = self.fixture.read(stage, budget_ms)
        app = App.from_report(data)
        if app.owner.team != self.fixture.team or app.owner.origin != self.fixture.origin:
            raise ValueError("unexpected fixture identity")
        app.roster(data)
        self.fixture.app = app
        return self._proof(request, data)

    def create(self, request, budget_ms):
        Path(self.fixture.team + "-create").touch(exist_ok=False)
        if self.fixture.team == "blue":
            self._created(request, "interrupted", budget_ms)
            checkpoint = Checkpoint(self.fixture.cache, request, self.target)
            path = Path("blue-checkpoint")
            self.fixture.receipt = checkpoint.save(path.read_bytes())
            path.unlink()
            Path("blue-saved").touch(exist_ok=False)
            raise TimeoutError("readback interrupted")
        # Only release the fixed retry after both the live roster and the
        # Terraform owner have been confirmed. No retry on unknown identity.
        self._created(request, "committed", budget_ms)
        prior = self.fixture.read("committed")
        Path("green-reconcile").touch(exist_ok=False)
        proof = self._created(request, "created", budget_ms)
        if self.fixture.read("created") != prior:
            raise ValueError("write retry changed the roster or owner")
        return proof

    def inspect(self, request, budget_ms):
        if self.fixture.team != "blue" or request.operation != "create" or request.sequence != 1:
            raise ValueError("unexpected recovery")
        prior = self.fixture.read("interrupted", budget_ms)
        checkpoint = Checkpoint(self.fixture.cache, request, self.target)
        with Path("blue-recovered").open("xb") as recovered:
            recovered.write(checkpoint.restore(self.fixture.receipt))
        Path("blue-resume").touch(exist_ok=False)
        proof = self._created(request, "created", budget_ms)
        if self.fixture.read("created") != prior:
            raise ValueError("recovery changed fixture")
        return proof

    def reset(self, request, budget_ms):
        Path(self.fixture.team + "-reset").touch(exist_ok=False)
        data = self.fixture.read("restored", budget_ms)
        self.fixture.app.roster(data)
        if data["updates"] != 1:
            raise ValueError("unconfirmed reset")
        return self._proof(request, data)

    def delete(self, request, budget_ms):
        team = self.fixture.team
        retry = request.sequence == 4
        Path(team + ("-retry" if retry else "-remove")).touch(exist_ok=False)
        failed = team == "blue" and not retry
        data = self.fixture.read("failed4" if failed else "removed", budget_ms)
        attempts = 4 if failed else (5 if retry else 1)
        if self.fixture.app.removal(data, attempts) != (
                "still_present" if failed else "confirmed_absent"):
            raise ValueError("unconfirmed cleanup")
        return self._proof(request, data)


class Fixture(TeamServer):
    """One fixed TLS fake's observations. Control stays outside the public handler."""
    def __init__(self, team, store):
        self.store = store
        self.team = team
        self.stage = "created"
        initial = self.read("initial")
        if initial["team"] != team or Path(team + "-created.json").exists():
            raise ValueError("unexpected initial fixture")
        self.origin = initial["origin"]
        if team == "blue":
            cache = TemporaryDirectory()
            self.cache = Path(cache.name)
            LoopbackActions(self).dispatch("create", 1, "pending")
            # The live lease suppresses duplicate effects. Reopen the client
            # and advance only the dispatcher clock past its recovery limit.
            assert self.app and not Path("blue-created.json").exists()
            del self.app
        self.actions = LoopbackActions(self, offset=961 if team == "blue" else 0)
        self.actions.dispatch("create", 1, "ready")
        if team == "blue":
            Path("blue-recovered").unlink()
            cache.cleanup()
        data = self.read(self.stage)
        self.owner = self.app.owner
        lease = store.begin(SCOPE, self.app, "create", monotonic())
        state = store.finish(SCOPE, lease, monotonic(), data)
        game = deploy(self.owner, self.app.roster(data))
        assert game.state == state
        super().__init__(game=game)
        Thread(target=self.serve_forever, daemon=True).start()

    def read(self, stage, budget_ms=20000):
        path = Path(f"{self.team}-{stage}.json")
        deadline = monotonic() + min(20, budget_ms / 1000)
        while not path.exists():
            if monotonic() > deadline:
                raise TimeoutError(path)
            sleep(0.025)
        return json.loads(path.read_text())

    def observe(self, data):
        if not self.game.state.app:
            return super().observe(data)
        lease = None
        if (isinstance(data, dict) and data.get("action") == "reset"
                and data.get("revision") == self.game.revision and data.get("value") is None
                and self.stage == "created"):
            # Release exactly one pre-scheduled reset; the Go fixture owns apply.
            lease = self.store.begin(SCOPE, self.app, "reset", monotonic())
            self.actions.dispatch("reset", 2, "ready")
            self.stage = "restored"
        report = self.read(self.stage)
        if self.stage == "restored" and report["updates"] != 1:
            return None
        if lease:
            restored = self.store.finish(SCOPE, lease, monotonic(), report)
            if restored.phase != "ready":
                return None
        self.game = replace(self.game, roster=self.app.roster(report))
        payload = super().observe(data)
        if isinstance(data, dict) and data.get("action") == "publish":
            self.store.publish(SCOPE, self.app, self.game.state.generation, payload["settings"])
        assert self.store.read(SCOPE, self.app) == self.game.state
        return payload

    def cleanup(self, *, retry=False):
        with self.lock:
            lease = self.store.begin(SCOPE, self.app, "remove", monotonic())
            state = self.store.read(SCOPE, self.app)
            assert state.phase == "removing"
            self.actions.dispatch("delete", 4 if retry else 3,
                                  "failed" if self.team == "blue" and not retry else "removed")
            if self.team == "blue" and not retry:
                for attempt in range(1, 5):
                    data = self.read("failed" + str(attempt))
                    assert data["instances"] > 0 and data["deletes"] == attempt
                    assert data["space"] and data["app"] and len(data["rows"]) == 3
                    assert data["app_id"] == self.app.app_id
                    state = self.store.finish(SCOPE, lease, monotonic(), data)
                assert state.phase == "remove_failed" and state.retained
                assert self.owner.space in state.error
            else:
                data = self.read("removed")
                assert data["origin"] == self.owner.origin
                assert not data["app"] and not data["space"] and not data["rows"]
                assert data["instances"] == 0
                state = self.store.finish(SCOPE, lease, monotonic(), data)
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
    expect(page.locator("#score h2")).to_have_text("獲得点 · 100 / 100")
    assert fixture.game.solved and fixture.game.points == 100
    print(f"{fixture.team} scored {fixture.game.points}")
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
    store = Store(*SCOPE)
    with sync_playwright() as pw, Fixture("blue", store) as blue, Fixture("green", store) as green:
        browser = pw.chromium.launch(executable_path=which("chromium"))
        assert blue.owner.origin != green.owner.origin
        assert blue.game.phrase != green.game.phrase
        left, right = open_list(browser, blue), open_list(browser, green)
        exercise_host(browser, "ja", 1280, checkpoint="created", observed=blue.read("created"), answer=blue.game.phrase)
        score_and_reset(left, blue)
        exercise_host(browser, "en", 1280, checkpoint="restored", observed=blue.read("restored"), answer=blue.game.phrase)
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
        assert store.allocated and store.read(SCOPE, green.app) is None
        failed = blue.actions.ledger().read()
        assert failed.record.status == "failed"
        green.actions.verify_retirement(5)
        green_store = green.actions.ledger()
        green_receipt = retire_team(green_store, green_store.read())
        assert blue.actions.ledger().read() == failed
        blue.cleanup(retry=True)
        blue.actions.verify_retirement(8)
        blue_store = blue.actions.ledger()
        blue_receipt = retire_team(blue_store, blue_store.read())
        assert not store.allocated
        left.locator('[data-action="read"]').click()
        unavailable(left, "この練習環境は撤去されました")
        blue.shutdown()
        green.shutdown()
        browser.close()
        organizer = FinalSDK(Path.cwd())
        assert organizer.present
        assert destroy(replace(blue_store, client=organizer), End(True, True, True, True),
                       (green_receipt, blue_receipt)) == "removed"
        assert not organizer.present
        print("Team records removed. Separate offline organizer cleanup confirmed in fake SDK.")
        print("Both browser flows and teardown checks passed.")

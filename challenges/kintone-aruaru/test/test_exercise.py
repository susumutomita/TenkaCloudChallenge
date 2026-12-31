"""python3 -m unittest discover -s test"""
import copy
import http.client
import json
import pathlib
import re
import sys
import threading
import types
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "tools"), str(ROOT / "test")]
import build
import preflight
import serve
from kintone_double import Tenant

SEED = "TestSeed0123456789abcdefABCDEF01"
CODE = f"TC{{smile_{SEED}}}"
LOGIN = {
    "baseUrl": "https://example.cybozu.com",
    "user": "booth",
    "password": "b-secret",
    "staffUser": "u-hinata",
    "staffPassword": "h-secret",
}


class Browser:
    """What the page does: send an action, keep the ticket."""

    def __init__(self, module):
        self.module, self.ticket = module, None

    def send(self, action, status=200, **change):
        body = json.dumps({"do": action, "ticket": self.ticket, **change})
        answer = self.module.handler({"httpMethod": "POST", "body": body}, None)
        assert answer["statusCode"] == status, answer
        view = json.loads(answer["body"])
        self.ticket = view.get("ticket", self.ticket)
        return view

    def faces(self, action="look", **change):
        return list(self.send(action, **change)["people"].values())

    def settings(self, **change):
        for key, value in change.items():
            self.send("set", key=key, value=value)
        self.send("save")
        return self.send("update")


class Practice(unittest.TestCase):
    def setUp(self):
        self.browser = Browser(serve.load(SEED))

    def test_four_slips_four_fixes_and_the_faces_change_one_at_a_time(self):
        browser = self.browser
        self.assertEqual(browser.faces("start"), ["leak", "risk", "nameless", "listed"])
        self.assertEqual(browser.faces("update"), ["fine", "risk", "nameless", "listed"])
        edited = browser.send("set", key="recordDeletable", value=False)
        self.assertFalse(edited["settings"]["pending"])
        saved = browser.send("save")
        self.assertEqual(list(saved["people"].values()), ["fine", "risk", "nameless", "listed"])
        self.assertTrue(saved["settings"]["pending"], "saving alone reaches nobody")
        self.assertEqual(browser.faces("update"), ["fine", "fine", "nameless", "listed"])
        self.assertNotIn("smile_", json.dumps(browser.send("look")))
        view = browser.settings(お名前="READ")
        self.assertEqual(list(view["people"].values()), ["fine", "fine", "fine", "listed"])
        self.assertNotIn("code", view)
        self.assertEqual(len(view["screen"]["guests"]), 6)
        view = browser.settings(guestView=False)
        self.assertEqual(len(view["screen"]["guests"]), 5)
        self.assertEqual(set(view["people"].values()), {"fine"})
        self.assertEqual(view["code"], CODE)
        self.assertTrue(view["clock"]["finished"])

    def test_every_editor_survives_reload_and_separates_cancel_save_and_publish(self):
        for page, key, value, person in (
            ("app", "recordDeletable", False, "kenta"),
            ("field", "お名前", "READ", "hinata"),
            ("record", "guestView", False, "nagi"),
        ):
            with self.subTest(page):
                browser = Browser(self.browser.module)
                browser.send("start")
                self.assertEqual(browser.send("update")["settings"]["page"], "list")
                browser.send("open", page="form")
                baseline = browser.send("open", page="settings")
                browser.send("open", page=page)
                edited = browser.send("set", key=key, value=value)
                resumed = Browser(browser.module)
                resumed.ticket = browser.ticket
                self.assertEqual(resumed.send("look")["settings"], edited["settings"])
                self.assertEqual(edited["settings"]["page"], page)
                self.assertFalse(edited["settings"]["pending"])
                self.assertEqual(resumed.send("cancel")["settings"], baseline["settings"])
                resumed.send("open", page=page)
                resumed.send("set", key=key, value=value)
                saved = resumed.send("save")
                self.assertTrue(saved["settings"]["pending"])
                self.assertEqual(saved["settings"]["page"], "settings")
                self.assertEqual(saved["people"], baseline["people"])
                self.assertEqual(saved["screen"], baseline["screen"])
                self.assertEqual(resumed.send("update")["people"][person], "fine")

    def test_form_settings_changed_sections_and_return_to_list(self):
        send = self.browser.send
        self.assertEqual(send("start")["settings"]["page"], "list")
        self.assertEqual(send("open", page="form")["settings"]["page"], "form")
        self.assertEqual(send("open", page="settings")["settings"]["changed"], ["field"])
        for page, key, expected in (
            ("app", "recordDeletable", ["app", "field"]),
            ("record", "guestView", ["app", "record", "field"]),
        ):
            send("open", page=page)
            before = send("look")["settings"]["changed"]
            self.assertEqual(send("set", key=key, value=False)["settings"]["changed"], before)
            self.assertEqual(send("save")["settings"]["changed"], expected)
        send("open", page="app")
        send("set", key="recordDeletable", value=True)
        self.assertEqual(send("save")["settings"]["changed"], ["record", "field"])
        applied = send("update")["settings"]
        self.assertEqual(applied["page"], "list")
        self.assertEqual(applied["changed"], [])
        self.assertFalse(applied["pending"])

    def test_record_edit_and_delete_apply_to_nagi_only(self):
        browser = self.browser
        browser.send("start")
        view = browser.settings(guestEdit=False, guestDelete=False)
        for guest in view["screen"]["guests"]:
            regular = guest["kind"] == "一般"
            self.assertEqual(guest["checkable"], regular)
            self.assertEqual(guest["deletable"], regular)
        view = browser.settings(guestView=False)
        self.assertFalse(view["settings"]["guestEdit"])
        self.assertFalse(view["settings"]["guestDelete"])
        self.assertTrue(browser.settings(guestEdit=True)["settings"]["guestView"])

    def test_previous_signed_round_keeps_saved_changes(self):
        browser = self.browser
        browser.send("start")
        state = browser.module.unseal(browser.ticket)
        del state["page"]
        for side in ("live", "draft"):
            del state[side]["guestDelete"], state[side]["guestEdit"]
        state["draft"]["guestView"] = False
        browser.ticket = browser.module.seal(state)
        self.assertEqual(browser.send("look")["settings"]["page"], "list")
        self.assertEqual(browser.send("update")["people"]["nagi"], "fine")

    def test_shortcuts_leave_somebody_unhappy_and_nobody_gets_the_code(self):
        good = {"guestView": False, "recordDeletable": False, "お名前": "READ", "電話番号": "NONE"}
        for change, faces in (
            ({"recordViewable": False}, ["fine", "fine", "closed", "missing"]),
            ({"recordEditable": False}, ["fine", "fine", "readonly", "fine"]),
            ({"来場": "READ"}, ["fine", "fine", "readonly", "fine"]),
            ({"電話番号": "READ"}, ["leak", "fine", "fine", "fine"]),
            ({"recordDeletable": True}, ["fine", "risk", "fine", "fine"]),
        ):
            with self.subTest(change):
                browser = Browser(self.browser.module)
                browser.send("start")
                view = browser.settings(**{**good, **change})
                self.assertEqual(list(view["people"].values()), faces)
                self.assertNotIn("code", view)

    def test_other_settings_with_the_same_effect_are_right(self):
        self.browser.send("start")
        view = self.browser.settings(
            recordDeletable=False, recordAddable=False, 区分="NONE", guestView=False, お名前="WRITE"
        )
        self.assertEqual(view["code"], CODE)

    def test_a_ticket_cannot_be_forged_or_moved_to_another_team(self):
        browser, module = self.browser, self.browser.module
        browser.send("start")
        browser.settings(recordDeletable=False, お名前="READ", guestView=False)
        solved = browser.ticket
        self.assertIn("code", browser.send("look"))
        self.assertNotIn(SEED, module.base64.urlsafe_b64decode(solved.partition(".")[0]).decode())
        text, _, proof = solved.partition(".")
        other = Browser(serve.load("AnotherSeed0123456789abcdefABCDE"))
        for forged in (text + "." + "0" * 64, "A" + solved, text, ".", "日本語.x", 7, ["x"], solved[:-1]):
            browser.ticket = forged
            self.assertNotIn("code", browser.send("look"), forged)
        other.ticket = solved
        self.assertNotIn("code", other.send("look"))
        self.assertNotEqual(proof, "")

    def test_settings_wait_for_the_start_and_again_forgets_the_round(self):
        browser = self.browser
        original = browser.send("look")["settings"]
        self.assertTrue(original["app"]["recordDeletable"])
        untouched = browser.send("set", key="recordDeletable", value=False)["settings"]
        self.assertEqual(untouched, original)
        self.assertTrue(untouched["app"]["recordDeletable"])
        browser.send("start")
        browser.settings(recordDeletable=False, お名前="READ", guestView=False)
        view = browser.send("again")
        self.assertEqual(list(view["people"].values()), ["leak", "risk", "nameless", "listed"])
        self.assertEqual(view["clock"], {"elapsed": None, "finished": False})

    def test_bad_requests_are_refused(self):
        handler = self.browser.module.handler
        self.browser.send("start")
        for change in ({"key": "appEditable", "value": True}, {"key": "お名前", "value": "ALL"},
                       {"key": "recordDeletable", "value": "no"}, {}, {"key": ["x"], "value": 1}):
            self.browser.send("set", 400, **change)
        for body in (None, "", "[]", "7", "{"):
            self.assertEqual(handler({"httpMethod": "POST", "body": body}, None)["statusCode"], 400)
        self.assertEqual(handler({"httpMethod": "PUT"}, None)["statusCode"], 405)


class Real(unittest.TestCase):
    def setUp(self):
        users = {"booth": "b-secret", "u-hinata": "h-secret", "visitor": "never-given"}
        self.tenant = Tenant("example.cybozu.com", users, "booth")
        patch = mock.patch.object(http.client, "HTTPSConnection", self.tenant.connection)
        patch.start()
        self.addCleanup(patch.stop)

    def browser(self, **change):
        return Browser(serve.load(SEED, json.dumps({**LOGIN, **change})))

    def prepared(self, browser):
        for _ in range(12):
            view = browser.send("look")
            if view["phase"] == "ready":
                return view
        self.fail(view)

    def visitor(self, *calls):
        for method, path, body in calls:
            self.tenant.handle("visitor", method, path, body)

    def test_a_visitor_repairs_the_real_app_and_starting_over_reuses_it(self):
        browser = self.browser(playerUser="visitor")
        module = browser.module
        view = self.prepared(browser)
        self.assertEqual(list(view["people"].values()), ["leak", "risk", "nameless", "listed"])
        self.assertEqual(view["settingsUrl"], "https://example.cybozu.com/k/admin/app/flow?app=1")
        self.assertEqual(view["player"], "visitor")
        self.assertNotIn("secret", json.dumps(view) + str(module.unseal(browser.ticket)))
        browser.send("start")
        place = module.tenant()
        self.visitor(
            ("PUT", "preview/record/acl.json", {"app": "1", "rights": module.record_rights(place, False)}),
            ("PUT", "preview/app/acl.json", {"app": "1", "rights": module.app_rights(place, False)}),
            ("PUT", "preview/field/acl.json", {"app": "1", "rights": module.field_rights(place, "電話番号")}),
        )
        self.assertEqual(browser.faces(), ["leak", "risk", "nameless", "listed"], "not published yet")
        self.visitor(("POST", "preview/app/deploy.json", {"apps": [{"app": "1"}]}))
        self.assertEqual(browser.send("look")["code"], CODE)

        self.assertEqual(browser.send("again")["phase"], "preparing")
        view = self.prepared(browser)
        self.assertEqual(list(view["people"].values()), ["leak", "risk", "nameless", "listed"])
        self.assertEqual(self.tenant.calls.count("POST /k/v1/preview/app.json"), 1)
        self.assertEqual(len(self.tenant.apps["1"]["records"]), 6)
        # A browser without a ticket finds the same app by its name.
        self.prepared(self.browser(playerUser="visitor"))
        self.assertEqual(len(self.tenant.apps), 1)

    def test_removing_the_numbers_or_the_guests_protects_nobody(self):
        browser = self.browser()
        self.prepared(browser)
        browser.send("start")
        app, module = self.tenant.apps["1"], browser.module
        place = module.tenant()
        app["live"].update(record=module.record_rights(place, False), app=module.app_rights(place, False), field=module.field_rights(place, "電話番号"))
        kept = copy.deepcopy(app["records"])
        third = list(app["records"])[2]
        app["records"][third]["電話番号"]["value"] = ""
        view = browser.send("look")
        self.assertEqual(list(view["people"].values()), ["gone", "fine", "fine", "fine"])
        self.assertNotIn("code", view)
        app["records"] = {number: row for number, row in kept.items() if number != third}
        self.assertEqual(browser.faces(), ["fine", "fine", "missing", "fine"])
        app["records"] = kept
        self.assertEqual(browser.send("look")["code"], CODE)
        app["live"]["app"] = app["live"]["app"][:-1]
        self.assertEqual(browser.faces(), ["fine", "fine", "closed", "missing"])
        self.assertNotIn("code", browser.send("look"))

    def test_a_different_record_rule_with_the_same_outcome_is_accepted(self):
        browser = self.browser()
        self.prepared(browser)
        browser.send("start")
        module = browser.module
        place = module.tenant()
        rules = module.record_rights(place)
        # An explicit staff restriction also works when Everyone can still see Nagi.
        rules[0]["entities"].insert(0, {
            "entity": {"type": "USER", "code": "u-hinata"},
            "viewable": False, "editable": False, "deletable": False,
        })
        self.tenant.apps["1"]["live"].update(
            app=module.app_rights(place, False), field=module.field_rights(place, module.PHONE),
            record=rules,
        )
        view = browser.send("look")
        self.assertEqual(view["code"], CODE)
        self.assertNotIn("なぎ", json.dumps(view["screen"], ensure_ascii=False))
        self.assertNotIn("090-", json.dumps(view["screen"]))

    def test_only_the_intact_surprise_guest_may_disappear_from_reception(self):
        browser = self.browser(playerUser="visitor")
        self.prepared(browser)
        browser.send("start")
        module, app = browser.module, self.tenant.apps["1"]
        place, live = module.tenant(), app["live"]
        self.assertEqual(live["fields"]["区分"]["type"], "DROP_DOWN")
        self.assertEqual(set(live["fields"]["区分"]["options"]), {"一般", "秘密のゲスト"})
        self.assertLess(self.tenant.calls.index("PUT /k/v1/preview/record/acl.json"),
                        self.tenant.calls.index("POST /k/v1/preview/app/deploy.json"))
        self.assertEqual(live["record"], module.record_rights(place))
        live.update(app=module.app_rights(place, False), field=module.field_rights(place, "電話番号", "区分"))
        self.assertEqual(browser.faces()[-1], "listed")
        live["record"] = module.record_rights(place, False)
        self.assertEqual(len(module.records(place, place["staff"], 1)), 5)
        for user in ("booth", "visitor"):
            self.assertEqual(len(self.tenant.handle(user, "GET", "records.json", {"app": 1})["records"]), 6)
        kept = copy.deepcopy(app["records"])
        for key, value in (("電話番号", ""), ("お名前", "別人"), ("来場", ["来場しました"]), ("区分", "一般")):
            with self.subTest(key):
                app["records"] = copy.deepcopy(kept)
                app["records"]["4"][key]["value"] = value
                self.assertNotIn("code", browser.send("look"))
        app["records"] = copy.deepcopy(kept)
        del app["records"]["4"]
        self.assertEqual(browser.faces()[-1], "missing")
        self.assertNotIn("code", browser.send("look"))
        app["records"] = kept
        live["record"][0]["entities"] = live["record"][0]["entities"][-1:]
        self.assertNotIn("code", browser.send("look"), "manager lost sight of Nagi")
        live["record"] = module.record_rights(place, False)
        live["record"].append({**live["record"][0], "filterCond": '区分 in ("一般")'})
        self.assertNotIn("code", browser.send("look"), "regular guests were hidden too")
        live["record"].pop()
        self.assertEqual(browser.send("look")["code"], CODE)

    def test_an_interrupted_preparation_goes_on_with_the_same_app(self):
        browser = self.browser()
        self.tenant.fail = {"PUT /k/v1/preview/app/acl.json": 503}
        browser.send("look")
        view = browser.send("look")
        self.assertEqual((view["phase"], view["failure"], view["done"]), ("failed", "503 GAIA_XX", ["create"]))
        self.prepared(browser)
        self.assertEqual(self.tenant.calls.count("POST /k/v1/preview/app.json"), 1)

    def test_an_outage_during_play_keeps_the_round(self):
        browser = self.browser()
        self.prepared(browser)
        started = browser.send("start")
        self.tenant.fail = {"GET /k/v1/records.json": TimeoutError()}
        self.assertEqual(browser.send("look", 503), {"error": "TimeoutError"})
        self.assertEqual(browser.send("look")["people"], started["people"])

    def test_half_a_login_is_an_error_and_never_practice(self):
        module = serve.load(SEED)
        self.assertIsNone(module.checked_tenant(None))
        for change in (
            {"staffPassword": ""}, {"staffUser": "booth"}, {"playerUser": "u-hinata"},
            {"baseUrl": "http://example.cybozu.com"}, {"baseUrl": "https://example.cybozu.com.evil.test"},
            {"baseUrl": "https://user@example.cybozu.com"}, {"baseUrl": "https://example.cybozu.com/k/"},
            {"baseUrl": "https://cybozu.com"}, {"baseUrl": "https://example.cybozu.com\n.evil.test"},
        ):
            with self.subTest(change), self.assertRaises(module.Problem) as caught:
                module.checked_tenant(json.dumps({**LOGIN, **change}))
            self.assertNotIn("secret", str(caught.exception))
        for text in ("", "not json", "[]", "7"):
            with self.subTest(text), self.assertRaises(module.Problem):
                module.checked_tenant(text)
        for good in ("https://a.kintone.com", "https://a.s.cybozu.com/", "https://a.cybozu.cn"):
            self.assertTrue(module.checked_tenant(json.dumps({**LOGIN, "baseUrl": good})))

    def test_the_login_comes_from_parameter_store(self):
        def ssm(outcome):
            def get_parameter(**given):
                self.assertEqual(given, {"Name": "/a/b", "WithDecryption": True})
                if isinstance(outcome, str):
                    return {"Parameter": {"Value": outcome}}
                raise outcome

            client = types.SimpleNamespace(get_parameter=get_parameter)
            return mock.patch.dict(sys.modules, boto3=types.SimpleNamespace(client=lambda _: client))

        def refusal(code):
            error = Exception(code)
            error.response = {"Error": {"Code": code}}
            return error

        def phase(outcome):
            module = types.ModuleType("index")
            exec(compile(build.source(), "index.py", "exec"), module.__dict__)
            with ssm(outcome), mock.patch.dict("os.environ", TENANT_PARAMETER="/a/b"):
                view = Browser(module).send("look")
            return view["mode"], view["phase"], view.get("failure")

        self.assertEqual(phase(refusal("ParameterNotFound")), ("practice", "ready", None))
        self.assertEqual(phase(json.dumps(LOGIN)), ("kintone", "preparing", None))
        self.assertEqual(
            phase(refusal("AccessDeniedException")),
            ("kintone", "failed", "Parameter Store AccessDeniedException"),
        )
        self.assertEqual(phase("{}")[:2], ("kintone", "failed"))

    def test_the_organizers_preflight(self):
        module, lines = self.browser().module, []
        preflight.preflight(module, log=lines.append)
        self.assertEqual(set(self.tenant.calls), {"GET /k/v1/apps.json"}, "the short form only reads")
        preflight.preflight(module, True, lines.append, wait=0)
        self.assertIn("ok   everything fixed: fine, fine, fine, fine", lines)
        self.assertNotIn("secret", "\n".join(lines))
        practice = serve.load(SEED)
        with self.assertRaises(practice.Problem):
            preflight.preflight(practice, log=lines.append)
        self.tenant.users["u-hinata"] = "changed"
        with self.assertRaisesRegex(module.Problem, "401 CB_WA01"):
            preflight.preflight(module, log=lines.append)


class Delivery(unittest.TestCase):
    def test_the_template_carries_the_current_sources(self):
        text = build.built()
        self.assertEqual(text, build.TEMPLATE.read_text("ascii"), "run python3 tools/build.py")
        self.assertLess(len(text), build.LIMIT)

    def test_the_page_survives_packing_and_runs_only_its_own_script(self):
        module = serve.load(SEED)
        answer = module.handler({"httpMethod": "GET"}, None)
        self.assertEqual(answer["body"], build.page())
        self.assertEqual(answer["headers"]["Content-Type"], "text/html; charset=utf-8")
        script = re.search(r'<script type="module">(.*?)</script>', answer["body"], re.S)[1]
        digest = build.base64.b64encode(build.hashlib.sha256(script.encode()).digest()).decode()
        self.assertIn(f"script-src 'sha256-{digest}'", answer["body"])
        self.assertEqual(answer["body"].count("<script"), 1)
        self.assertNotRegex(answer["body"], r'\son\w+="|\sstyle="|innerHTML')
        for text in ("", "a", "abcabcabcabcabcabc", "x" * 1000, build.page() * 3):
            self.assertEqual(module.unpack(build.pack(text.encode())), text)

    def test_the_page_says_nothing_about_the_answer(self):
        self.assertNotRegex(build.page(), r"TC\{\w|FLAG_SEED|smile_|hmac")

    def test_the_local_server_answers_like_the_function(self):
        with serve.server(serve.load(SEED)) as running:
            threading.Thread(target=running.serve_forever, daemon=True).start()
            connection = http.client.HTTPConnection("127.0.0.1", running.server_port)
            connection.request("GET", "/")
            answer = connection.getresponse()
            self.assertEqual((answer.status, answer.read().decode()), (200, build.page()))
            connection.request("POST", "/", json.dumps({"do": "look"}))
            self.assertEqual(json.load(connection.getresponse())["mode"], "practice")
            connection.close()
            running.shutdown()


if __name__ == "__main__":
    unittest.main()

import json
from dataclasses import replace
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import Mock
from zipfile import ZipFile

from game import deploy
from host.roles import RoleJudge
from infra.handlers import Grant, Invocation, Judge, Lifecycle
from infra.runtime import Dispatcher, ObjectStore, Refused
from test.customization import verified_panel
from test.internal import Context
from test.role_fixture import Fixture, IDS, OWNER
from test.storage import SCOPE, DiskS3
from test.test_dispatch import FixedActions
from tools.package import assemble


class AdapterTests(TestCase):
    def setUp(self):
        self.fixture = Fixture()
        self.answer = deploy().phrase
        self.service = RoleJudge(OWNER, IDS, self.fixture.reads, answer=self.answer)
        self.grant = Grant(OWNER, SCOPE.stack, "judge", 11)
        self.context = Context(SCOPE, SCOPE.physical_id())
        self.handler = Judge(self.service, SCOPE.stack,
                             lambda ctx: self.grant if ctx is self.context else None,
                             lambda: self.fixture.current.identity, lambda: 10)
        self.event = {"operation": "judge"}

    def test_scope_before_reads(self):
        self.service.response = Mock(side_effect=AssertionError)
        for field, value in (("team","green"), ("viewer","hinata"), ("generation",2), ("app",43)):
            bad = replace(self.grant, identity=replace(OWNER, **{field: value}))
            handler = replace(self.handler, authenticate=lambda ctx: bad)
            self.assertEqual(handler(self.event, self.context)["statusCode"], 403)
        for grant in (None, replace(self.grant, expires=10), replace(self.grant, operation="reset"),
                      replace(self.grant, stack="other")):
            handler = replace(self.handler, authenticate=lambda ctx: grant)
            self.assertEqual(handler(self.event, self.context)["statusCode"], 403)
        for event in (None, {}, {"operation": "create"}, dict(self.event, team="blue"),
                      dict(self.event, destination="other"), dict(self.event, grant=self.grant)):
            self.assertEqual(self.handler(event, self.context)["statusCode"], 403)
        self.assertEqual(self.handler(self.event, replace(self.context))["statusCode"], 403)
        self.service.response.assert_not_called()

    def test_recheck_after_read_and_no_diagnostics(self):
        self.fixture.show_publication(2, (True,)*4)
        for alternate in (Mock(side_effect=[OWNER, replace(OWNER, app=43)]),
                          Mock(side_effect=ValueError("private diagnostic"))):
            result = replace(self.handler, current=alternate)(self.event, self.context)
            self.assertEqual(result["statusCode"], 503)
            self.assertEqual(result["body"], "null")
        expired = replace(self.handler, clock=Mock(side_effect=[10, 11]))
        self.assertEqual(expired(self.event, self.context)["statusCode"], 503)

    def test_scoring_answer_only_after_all_four(self):
        result = self.handler(self.event, self.context)
        self.assertEqual(result["headers"]["Cache-Control"], "no-store")
        self.assertNotIn("phrase", json.loads(result["body"]))
        self.assertNotIn(self.answer, str(result))
        self.fixture.show_publication(2, (True,)*4)
        result = self.handler(self.event, self.context)
        self.assertEqual(json.loads(result["body"])["phrase"], self.answer)
        self.assertNotIn(self.answer.encode(), verified_panel())

    def test_bound_lifecycle_rejects_before_effects(self):
        actions = FixedActions()
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        store = ObjectStore(DiskS3(Path(tmp.name)), SCOPE)
        dispatcher = Dispatcher(store, actions, lambda: 10, lambda: 900000)
        bound = Invocation(SCOPE, "delivery-1", "create", 1)
        handler = Lifecycle(dispatcher, lambda ctx: bound if ctx is self.context else None)
        event = {"operation": "create", "requestId": bound.request_id, "physicalId": SCOPE.physical_id()}
        for bad in (dict(event, operation="delete"), dict(event, physicalId="other"),
                    dict(event, command="other"), dict(event, requestId="other")):
            with self.assertRaises(Refused):
                handler(bad, self.context)
        with self.assertRaises(Refused):
            handler(event, replace(self.context))
        self.assertFalse(actions.calls)
        self.assertEqual(handler(event, self.context)["status"], "ready")
        self.assertEqual(handler(event, self.context)["status"], "ready")
        self.assertEqual(len(actions.calls), 1)

    def test_disabled_review_package(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            assemble(folder)
            self.assertFalse((folder / "metadata.json").exists())
            config = json.loads((folder / "scoring-fragment.json").read_text())["scoring"]
            template = json.loads((folder / "template.yaml").read_text())
            self.assertEqual(template["Parameters"]["Delivery"]["AllowedValues"], ["disabled"])
            self.assertEqual(config["kind"], "flag")
            self.assertEqual((config["points"], config["wrongAnswerPenalty"]), (100, 5))
            self.assertEqual([h["penalty"] for h in config["hints"]], [10, 15, 25])
            self.assertEqual(list(template["Outputs"]), [config["flagOutputKey"]])
            variables = template["Resources"]["Judge"]["Properties"]["Environment"]["Variables"]
            self.assertEqual(variables["RECEPTION_CODE"], template["Outputs"]["ReceptionCode"]["Value"])
            self.assertNotIn("RECEPTION_CODE", str(template["Resources"]["Lifecycle"]))
            self.assertEqual((folder / "reception.js").read_bytes(), verified_panel())
            with ZipFile(folder / "internal-adapters.zip") as package:
                self.assertNotIn("infra/cleanup.py", package.namelist())
                self.assertIn("infra/handlers.py", package.namelist())
                for name in package.namelist():
                    self.assertNotIn(self.answer.encode(), package.read(name))

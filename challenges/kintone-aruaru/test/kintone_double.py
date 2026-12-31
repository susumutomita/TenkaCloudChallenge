"""A stand-in for one kintone tenant, at the level of HTTPS connections. It is NOT kintone.

It answers only the calls this exercise makes. The rules follow the official OpenAPI description
(https://github.com/kintone/openapi-spec): rows are in order of priority and the first that matches
decides, Everyone always comes last, whoever is not listed may do nothing, and settings change on a
preview copy that reaches people only after it is published.
"""
import base64
import copy
import json
from types import SimpleNamespace
from urllib.parse import parse_qsl, urlsplit

FLAGS = ("appEditable", "recordViewable", "recordAddable", "recordEditable", "recordDeletable")


class Refused(Exception):
    def __init__(self, status, code):
        super().__init__(code)
        self.status, self.code = status, code


class Tenant:
    def __init__(self, host, users, creator):
        self.host, self.users, self.creator = host, users, creator
        self.apps, self.calls, self.polls = {}, [], 0
        self.fail = {}  # {"PUT /k/v1/…": status or exception}, used once each

    # ---- http.client.HTTPSConnection -------------------------------------------------------------

    def connection(self, host, timeout):
        assert host == self.host and timeout <= 10
        given = {}

        def request(method, url, body, headers):
            # kintone takes everything but a GET, deleting included, as a JSON body.
            assert (method == "GET") == (body is None), (method, url)
            assert method == "GET" or "?" not in url, url
            given.update(method=method, url=url, body=body, headers=headers)

        def getresponse():
            status, body = self.answer(**given)
            return SimpleNamespace(status=status, read=lambda: json.dumps(body).encode())

        return SimpleNamespace(request=request, getresponse=getresponse, close=lambda: None)

    def answer(self, method, url, body, headers):
        path = urlsplit(url)
        call = f"{method} {path.path}"
        self.calls.append(call)
        failure = self.fail.pop(call, None)
        if isinstance(failure, Exception):
            raise failure
        if failure:
            return failure, {"code": "GAIA_XX", "message": "try later"}
        given = json.loads(body) if body else {}
        for key, value in parse_qsl(path.query):
            if key.endswith("]"):
                given.setdefault(key[: key.index("[")], []).append(value)
            else:
                given[key] = value
        try:
            header = headers["X-Cybozu-Authorization"]
            login, _, password = base64.b64decode(header).decode().partition(":")
            if self.users.get(login) != password:
                raise Refused(401, "CB_WA01")
            return 200, self.handle(login, method, path.path.removeprefix("/k/v1/"), given)
        except Refused as refused:
            return refused.status, {"code": refused.code, "message": "refused"}

    # ---- permissions -----------------------------------------------------------------------------

    @staticmethod
    def first(rows, login):
        everyone = {"type": "GROUP", "code": "everyone"}
        rows = sorted(rows, key=lambda row: row["entity"] == everyone)
        wanted = (everyone, {"type": "USER", "code": login})
        return next((row for row in rows if row["entity"] in wanted), {})

    def may(self, side, login, flag):
        return bool(self.first(side["app"], login).get(flag))

    def access(self, side, login, field):
        rule = next((rule for rule in side["field"] if rule["code"] == field), None)
        return self.first(rule["entities"], login).get("accessibility", "NONE") if rule else "WRITE"

    def record_access(self, side, login, record):
        for rule in side["record"]:
            if rule["filterCond"] == f'区分 in ("{record["区分"]["value"]}")':
                return self.first(rule["entities"], login)
        return dict.fromkeys(("viewable", "editable", "deletable"), True)

    def app(self, given, login, *flags, settings=False):
        app = self.apps.get(str(given["app"]))
        if not app or not (app["live"] or settings):
            raise Refused(404, "GAIA_AP01")
        allowed = (
            all(self.may(app["live"], login, flag) for flag in flags or ("appEditable",))
            if app["live"]
            else login == app["creator"]
        )
        if not allowed:
            raise Refused(403, "CB_NO02")
        return app

    # ---- the calls ---------------------------------------------------------------------------------

    def handle(self, login, method, path, given):
        call = f"{method} {path}"
        if call == "GET apps.json":
            seen = {
                number: app
                for number, app in self.apps.items()
                if app["live"] and self.may(app["live"], login, "recordViewable")
            }
            return {"apps": [{"appId": number, "name": app["name"]} for number, app in seen.items()]}
        if call == "POST preview/app.json":
            if login != self.creator:
                raise Refused(403, "CB_NO02")
            number = str(len(self.apps) + 1)
            owner = {"entity": {"type": "USER", "code": login}, **dict.fromkeys(FLAGS, True)}
            preview = {"fields": {}, "app": [owner], "field": [], "record": []}
            self.apps[number] = {
                "name": given["name"], "creator": login, "preview": preview, "live": None,
                "records": {}, "next": 1,
            }
            return {"app": number, "revision": "1"}
        if path.startswith("preview/app/deploy"):
            if method == "POST":
                for target in given["apps"]:
                    app = self.app(target, login, settings=True)
                    app["live"] = copy.deepcopy(app["preview"])
                return {}
            self.app({"app": given["apps"][0]}, login, settings=True)
            self.polls += 1  # publishing takes a while
            status = "SUCCESS" if self.polls % 3 == 0 else "PROCESSING"
            return {"apps": [{"app": given["apps"][0], "status": status}]}
        if path.startswith("preview/"):
            preview = self.app(given, login, settings=True)["preview"]
            if call == "GET preview/app/form/fields.json":
                return {"properties": preview["fields"]}
            if call == "POST preview/app/form/fields.json":
                if preview["fields"].keys() & given["properties"].keys():
                    raise Refused(400, "GAIA_FC01")
                preview["fields"].update(given["properties"])
                return {}
            kind = {
                "PUT preview/app/acl.json": "app",
                "PUT preview/field/acl.json": "field",
                "PUT preview/record/acl.json": "record",
            }[call]
            preview[kind] = given["rights"]
            return {}
        if call == "GET records.json":
            app = self.app(given, login, "recordViewable")
            shown = lambda record: {
                code: value
                for code, value in record.items()
                if code == "$id" or self.access(app["live"], login, code) != "NONE"
            }
            return {"records": [
                shown(record) for record in app["records"].values()
                if self.record_access(app["live"], login, record).get("viewable")
            ]}
        if call == "POST records.json":
            app, ids = self.app(given, login, "recordViewable", "recordAddable"), []
            for record in given["records"]:
                ids.append(str(app["next"]))
                app["records"][ids[-1]] = {"$id": {"value": ids[-1]}, **record}
                app["next"] += 1
            return {"ids": ids}
        if call == "DELETE records.json":
            app = self.app(given, login, "recordViewable", "recordDeletable")
            for number in given["ids"]:
                if not app["records"].pop(str(number), None):
                    raise Refused(404, "GAIA_RE01")
            return {}
        if call == "GET records/acl/evaluate.json":
            app = self.app(given, login, "recordViewable")
            live = app["live"]
            fields = {
                code: {
                    "viewable": self.access(live, login, code) != "NONE",
                    "editable": self.may(live, login, "recordEditable")
                    and self.access(live, login, code) == "WRITE",
                }
                for code in live["fields"]
            }
            record = {
                "viewable": True,
                "editable": self.may(live, login, "recordEditable"),
                "deletable": self.may(live, login, "recordDeletable"),
            }
            rights = []
            for number in given["ids"]:
                access = self.record_access(live, login, app["records"][number])
                effective = {key: bool(value and access.get(key)) for key, value in record.items()}
                rights.append({"id": number, "record": effective, "fields": fields})
            return {"rights": rights}
        raise AssertionError(f"the exercise does not call {call}")

"""The whole exercise: one function behind one address.

GET   the page.
POST  {"do": action, "ticket": text} -> what the page shows next, with a new ticket.

Nothing is stored on the server. A round travels in its ticket, which only this function can sign,
so deleting the stack leaves nothing behind. tools/build.py copies this file into template.yaml.
"""
import base64
import hashlib
import hmac
import json
import os
import re
import time

PAGE = ""  # tools/build.py puts the page here

NAME, KIND, PHONE, CAME = "お名前", "区分", "電話番号", "来場"
FIELDS = (NAME, KIND, PHONE, CAME)
CAME_OPTION = "来場しました"
REGULAR, SPECIAL = "一般", "秘密のゲスト"
GUESTS = tuple(
    (name, SPECIAL if name == "なぎ" else REGULAR, f"090-0000-{i:04}")
    for i, name in enumerate(("さくら", "いつき", "そら", "なぎ", "めい", "りく"), 1)
)
RIGHTS = ("recordViewable", "recordAddable", "recordEditable", "recordDeletable")
GUEST_RIGHTS = ("guestView", "guestEdit", "guestDelete")
STEPS = ("create", "form", "publish", "guests", "forget")
SEED = os.environ.get("FLAG_SEED", "")


class Problem(Exception):
    """Something the page can name: an answer from kintone, or a tenant setting that is wrong."""

    def __init__(self, reason, status=0):
        super().__init__(reason)
        self.status = status


# ---- how the four people feel -------------------------------------------------------------------
# Decided by what the reception staff can see and do, never by how the settings are written.


def feelings(opened, guests, intact=True, phones=True):
    regular = [guest for guest in guests if not guest["special"]]
    visible = len(regular) != len(guests)
    return {
        "sakura": "gone" if not phones else "leak" if any(guest["phone"] is not None for guest in guests) else "fine",
        "kenta": "risk" if any(guest["deletable"] for guest in guests) else "fine",
        "hinata": work(opened, regular),
        "nagi": "listed" if visible else "fine" if opened and intact else "missing",
    }


def work(opened, guests):
    if not opened:
        return "closed"
    names = [name for name, kind, _ in GUESTS if kind == REGULAR]
    if len(guests) != len(names):
        return "missing"
    if any(guest["name"] is None for guest in guests):
        return "nameless"
    if [guest["name"] for guest in guests] != names:
        return "missing"
    return "fine" if all(guest["checkable"] for guest in guests) else "readonly"


# ---- practice: a small model of the settings, for when there is no kintone -----------------------


def practice_round():
    app = dict.fromkeys(RIGHTS, True)
    # The names are hidden as well. The phone numbers were hidden too, but nobody published that.
    live = {"app": app, **dict.fromkeys(GUEST_RIGHTS, True), "field": {**dict.fromkeys(FIELDS, "WRITE"), NAME: "NONE"}}
    draft = {**live, "field": {**live["field"], PHONE: "NONE"}}
    return {"mode": "practice", "page": "list", "live": live, "draft": draft, "started": None, "finished": None}


def practice_view(live):
    app, field = live["app"], live["field"]
    if not app["recordViewable"]:
        return False, []
    shown = lambda code, value: None if field[code] == "NONE" else value
    return True, [
        {
            "special": kind == SPECIAL,
            "name": shown(NAME, name),
            "kind": shown(KIND, kind),
            "phone": shown(PHONE, phone),
            "checkable": app["recordEditable"] and field[CAME] == "WRITE" and (kind == REGULAR or live["guestEdit"]),
            "deletable": app["recordDeletable"] and (kind == REGULAR or live["guestDelete"]),
        }
        for name, kind, phone in GUESTS if kind == REGULAR or live["guestView"]
    ]


def practice_change(draft, key, value):
    if isinstance(value, bool) and (key in RIGHTS or key in GUEST_RIGHTS):
        guest = key in GUEST_RIGHTS
        view, *dependent = GUEST_RIGHTS if guest else (RIGHTS[0], *RIGHTS[2:])
        changed = {key: value}
        if key == view and not value:
            changed.update(dict.fromkeys(dependent, False))
        if key in dependent and value:
            changed[view] = True
        if guest:
            return {**draft, **changed}
        return {**draft, "app": {**draft["app"], **changed}}
    if key in FIELDS and value in ("NONE", "READ", "WRITE"):
        return {**draft, "field": {**draft["field"], key: value}}
    raise ValueError("unknown setting")


# ---- a real kintone ------------------------------------------------------------------------------
# Requests follow kintone's OpenAPI description: https://github.com/kintone/openapi-spec

_tenant = (0, None)


def tenant():
    """The kintone logins the organizer saved in Parameter Store. None: practice."""
    global _tenant
    name = os.environ.get("TENANT_PARAMETER")
    if not name:
        return None
    if time.time() - _tenant[0] > 60:
        _tenant = (time.time(), checked_tenant(read_parameter(name)))
    return _tenant[1]


def read_parameter(name):
    import boto3

    try:
        answer = boto3.client("ssm").get_parameter(Name=name, WithDecryption=True)
    except Exception as error:
        code = getattr(error, "response", {}).get("Error", {}).get("Code")
        if code == "ParameterNotFound":
            return None
        raise Problem(f"Parameter Store {code or type(error).__name__}") from error
    return answer["Parameter"]["Value"]


def checked_tenant(text):
    """Half a configuration is an error, never a silent return to practice."""
    if text is None:
        return None
    try:
        given = {key: str(value).strip() for key, value in json.loads(text).items()}
    except (ValueError, AttributeError):
        raise Problem("tenant: not a JSON object") from None
    wanted = ("baseUrl", "user", "password", "staffUser", "staffPassword")
    missing = [key for key in wanted if not given.get(key)]
    if missing:
        raise Problem("tenant: " + ", ".join(missing))
    host = re.fullmatch(
        r"https://([a-z0-9][a-z0-9-]*(?:\.s)?\.(?:cybozu\.com|kintone\.com|cybozu\.cn))/?",
        given["baseUrl"],
    )
    if not host:
        raise Problem("tenant: baseUrl")
    player = given.get("playerUser") or given["user"]
    if given["staffUser"] in (given["user"], player):
        raise Problem("tenant: staffUser must be another user")
    return {
        "host": host[1],
        "manager": (given["user"], given["password"]),
        "staff": (given["staffUser"], given["staffPassword"]),
        "player": player,
    }


def kintone(place, login, method, path, query=None, body=None):
    """One request. http.client follows no redirect, so a login never travels to another host."""
    import http.client
    from urllib.parse import urlencode

    headers = {"X-Cybozu-Authorization": base64.b64encode(":".join(login).encode()).decode()}
    if body is not None:
        body = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    url = f"/k/v1/{path}" + (f"?{urlencode(query)}" if query else "")
    connection = http.client.HTTPSConnection(place["host"], timeout=8)
    try:
        connection.request(method, url, body, headers)
        answer = connection.getresponse()
        text = answer.read()
    except OSError as error:
        raise Problem(type(error).__name__) from error
    finally:
        connection.close()
    try:
        parsed = json.loads(text or b"{}")
    except ValueError:
        parsed = None
    if answer.status != 200 or parsed is None:
        code = parsed.get("code") if isinstance(parsed, dict) else None
        raise Problem(f"{answer.status} {code or 'NOT_JSON'}", answer.status)
    return parsed


def kintone_round(app=None):
    # Starting over keeps the app: kintone has no public API that deletes one.
    done = ["create"] if app else []
    return {"mode": "kintone", "app": app, "done": done, "started": None, "finished": None}


def app_rights(place, deletable=True):
    """What a new app allows: everyone may do everything with the records."""
    row = lambda kind, code, manages: {
        "entity": {"type": kind, "code": code},
        "appEditable": manages,
        "recordViewable": True,
        "recordAddable": True,
        "recordEditable": True,
        "recordDeletable": manages or deletable,
        "recordImportable": manages,
        "recordExportable": manages,
    }
    return [row("USER", code, True) for code in managers(place)] + [
        row("GROUP", "everyone", False)
    ]


def managers(place):
    return sorted({place["manager"][0], place["player"]})


def field_rights(place, *hidden):
    row = lambda kind, code, access: {
        "accessibility": access,
        "entity": {"type": kind, "code": code},
    }
    return [
        {
            "code": field,
            "entities": [row("USER", code, "WRITE") for code in managers(place)]
            + [row("GROUP", "everyone", "NONE")],
        }
        for field in hidden
    ]


def record_rights(place, allow=True):
    def row(kind, code, on):
        return {"entity": {"type": kind, "code": code}, "viewable": on, "editable": on, "deletable": on}

    rows = [row("USER", code, True) for code in managers(place)]
    return [{"filterCond": f'{KIND} in ("{SPECIAL}")', "entities": rows + [row("GROUP", "everyone", allow)]}]


def records(place, login, app):
    query = {"app": app, "query": "order by $id asc limit 100"}
    return kintone(place, login, "GET", "records.json", query)["records"]


def prepare(place, state):
    """Do the next step, or as much of it as fits in one request, and return the new state."""
    boss, app = place["manager"], state["app"]
    call = lambda method, path, **rest: kintone(place, boss, method, path, **rest)
    step = STEPS[len(state["done"])]
    new = {**state}
    if step == "create":
        # One app for each team, found again by its name.
        title = "イベント受付 " + sign("app")[:4]
        found = call("GET", "apps.json", query={"name": title})["apps"]
        same = [entry["appId"] for entry in found if entry["name"] == title]
        new["app"] = int(same[0] if same else call("POST", "preview/app.json", body={"name": title})["app"])
    elif step == "form":
        present = call("GET", "preview/app/form/fields.json", query={"app": app})["properties"]
        fields = {}
        for code, kind, values in (
            (NAME, "SINGLE_LINE_TEXT", ()), (PHONE, "SINGLE_LINE_TEXT", ()),
            (KIND, "DROP_DOWN", (REGULAR, SPECIAL)), (CAME, "CHECK_BOX", (CAME_OPTION,)),
        ):
            fields[code] = {"type": kind, "code": code, "label": code}
            if values:
                fields[code]["options"] = {v: {"label": v, "index": str(i)} for i, v in enumerate(values)}
        fields = {code: field for code, field in fields.items() if code not in present}
        if fields:
            call("POST", "preview/app/form/fields.json", body={"app": app, "properties": fields})
        call("PUT", "preview/app/acl.json", body={"app": app, "rights": app_rights(place)})
        call("PUT", "preview/field/acl.json", body={"app": app, "rights": field_rights(place, NAME)})
        call("PUT", "preview/record/acl.json", body={"app": app, "rights": record_rights(place)})
    elif step == "publish":
        if not state.get("publishing"):
            call("POST", "preview/app/deploy.json", body={"apps": [{"app": app}]})
        status = call("GET", "preview/app/deploy.json", query={"apps[0]": app})["apps"][0]["status"]
        if status == "PROCESSING":
            return {**new, "publishing": True}
        new["publishing"] = False
        if status != "SUCCESS":
            raise Problem(f"publish {status}")
    elif step == "guests":
        old = [int(record["$id"]["value"]) for record in records(place, boss, app)]
        if old:
            call("DELETE", "records.json", body={"app": app, "ids": old})
        rows = [
            {
                NAME: {"value": name},
                KIND: {"value": kind},
                PHONE: {"value": phone},
                CAME: {"value": []},
            }
            for name, kind, phone in GUESTS
        ]
        new["ids"] = call("POST", "records.json", body={"app": app, "records": rows})["ids"]
    else:
        call("PUT", "preview/field/acl.json", body={"app": app, "rights": field_rights(place, NAME, PHONE)})
    return {**new, "done": [*state["done"], step]}


def kintone_view(place, state):
    """What the reception staff's own login gets from kintone."""
    app, staff = state["app"], place["staff"]
    ids = [str(number) for number in state["ids"]]
    try:
        given = {str(record["$id"]["value"]): record for record in records(place, staff, app)}
        present = [number for number in ids if number in given]
        rights = {}
        if present:
            query = {"app": app, **{f"ids[{at}]": number for at, number in enumerate(present)}}
            answer = kintone(place, staff, "GET", "records/acl/evaluate.json", query)
            rights = {str(right["id"]): right for right in answer["rights"]}
    except Problem as problem:
        if problem.status != 403:
            raise
        return False, []
    guests = []
    saved = {str(r["$id"]["value"]): r for r in records(place, place["manager"], app)}
    phones = True
    for number, (name, kind, phone) in zip(ids, GUESTS):
        row = saved.get(number, {})
        if kind == SPECIAL:
            intact = all(row.get(k, {}).get("value") == v for k, v in zip(FIELDS, (name, kind, phone, [])))
        elif (row or number in given) and row.get(PHONE, {}).get("value") != phone:
            phones = False
        if number not in given:
            continue
        right, record = rights.get(number), given[number]
        if not right or not right["record"]["viewable"]:
            raise Problem("record permissions unavailable")

        def shown(code):
            # A value that arrives is visible, whatever the evaluation says.
            value = record.get(code, {}).get("value")
            return (value or "") if value or right["fields"].get(code, {}).get("viewable") else None

        came = right["fields"].get(CAME, {}).get("editable")
        guests.append(
            {
                "special": kind == SPECIAL,
                "name": shown(NAME),
                "kind": shown(KIND),
                "phone": shown(PHONE),
                "checkable": bool(right["record"]["editable"] and came),
                "deletable": bool(right["record"]["deletable"]),
            }
        )
    return True, guests, intact, phones


# ---- one round -----------------------------------------------------------------------------------


def sign(text):
    return hmac.new(SEED.encode(), text.encode(), hashlib.sha256).hexdigest()


def seal(state):
    text = base64.urlsafe_b64encode(json.dumps(state).encode()).decode()
    return f"{text}.{sign('ticket v2 ' + text)}"


def unseal(ticket):
    text, _, proof = str(ticket or "").partition(".")
    if text.isascii() and hmac.compare_digest(proof.encode(), sign("ticket v2 " + text).encode()):
        return json.loads(base64.urlsafe_b64decode(text))
    return None


def play(request):
    """Apply one action to a round, then say what the page shows."""
    now, action = int(time.time() * 1000), request.get("do")
    try:
        place = tenant()
    except Problem as problem:
        return {"mode": "kintone", "phase": "failed", "steps": STEPS, "done": [], "failure": str(problem)}
    mode = "kintone" if place else "practice"
    state = unseal(request.get("ticket"))
    if not state or state["mode"] != mode:
        state = kintone_round() if place else practice_round()
    elif not place and "page" not in state:
        # A signed practice ticket from the single-screen version.
        state["page"] = "list"
        for side in ("live", "draft"):
            rights = state[side]
            rights["guestEdit"] = rights["guestDelete"] = rights["guestView"]
    if action == "again":
        state = kintone_round(state["app"]) if place else practice_round()

    ready = not place or len(state["done"]) == len(STEPS)
    if not ready:
        view = {"mode": mode, "phase": "preparing", "steps": STEPS}
        try:
            state = prepare(place, state)
        except Problem as problem:
            view = {**view, "phase": "failed", "failure": str(problem)}
        return {**view, "done": state["done"], "ticket": seal(state)}

    if action == "start" and not state["started"]:
        state["started"] = now
    playing = state["started"] and not state["finished"]
    if playing and not place:
        draft = state["draft"]
        if action == "open":
            page = request.get("page")
            if page not in ("list", "form", "settings", "app", "record", "field"):
                raise ValueError("unknown page")
            state["page"] = page
            state.pop("edit", None)
        elif action == "set":
            state["edit"] = practice_change(state.get("edit", draft), request.get("key"), request.get("value"))
        elif action in ("save", "cancel", "update"):
            state["page"] = "list" if action == "update" else "settings"
            if action == "save":
                state["draft"] = state.get("edit", draft)
            state.pop("edit", None)
            if action == "update":
                state["live"] = draft

    result = kintone_view(place, state) if place else practice_view(state["live"])
    people = feelings(*result)
    opened, guests = result[:2]
    for guest in guests:
        del guest["special"]  # never disclose a hidden category
    happy = set(people.values()) == {"fine"}
    if not happy:
        state["finished"] = None
    if happy and playing:
        state["finished"] = now
    view = {
        "mode": mode,
        "phase": "ready",
        "people": people,
        "screen": {"opened": opened, "guests": guests},
        "clock": {
            "elapsed": (state["finished"] or now) - state["started"] if state["started"] else None,
            "finished": bool(state["finished"]),
        },
        "ticket": seal(state),
    }
    if place:
        view["settingsUrl"] = f"https://{place['host']}/k/admin/app/flow?app={state['app']}"
        view["player"] = place["player"]
    else:
        draft, live = state["draft"], state["live"]
        changed = {
            "app": draft["app"] != live["app"],
            "record": any(draft[key] != live[key] for key in GUEST_RIGHTS),
            "field": draft["field"] != live["field"],
        }
        view["settings"] = {
            **state.get("edit", state["draft"]),
            "changed": [page for page in changed if changed[page]],
            "pending": any(changed.values()),
            "guests": GUESTS,
            "page": state["page"],
        }
    if state["finished"]:
        view["code"] = f"TC{{smile_{SEED}}}"
    return view


def reply(status, body, kind="application/json"):
    headers = {
        "Content-Type": f"{kind}; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
    }
    return {"statusCode": status, "headers": headers, "body": body}


def unpack(text):
    """Undo tools/build.py's pack(). Not zlib, because the Simulator's Python has none."""
    data, out, at = base64.b85decode(text), bytearray(), 0
    while at < len(data):
        size = data[at]
        if size < 128:  # that many bytes follow as they are
            out += data[at + 1 : at + 1 + size]
            at += 1 + size
        else:  # repeat size - 124 bytes from further back
            start = len(out) - data[at + 1] * 256 - data[at + 2]
            for index in range(start, start + size - 124):
                out.append(out[index])
            at += 3
    return out.decode()


def handler(event, context):
    if event["httpMethod"] == "GET":
        return reply(200, unpack(PAGE), "text/html")
    if event["httpMethod"] != "POST":
        return reply(405, "{}")
    try:
        request = json.loads(event.get("body") or "")
        if not isinstance(request, dict):
            raise ValueError("not an object")
        return reply(200, json.dumps(play(request)))
    except Problem as problem:
        # Looking at kintone failed for now; the page keeps the ticket and asks again.
        return reply(503, json.dumps({"error": str(problem)}))
    except ValueError:
        return reply(400, json.dumps({"error": "bad request"}))

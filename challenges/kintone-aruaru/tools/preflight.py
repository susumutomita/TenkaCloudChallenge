#!/usr/bin/env python3
"""The organizer's check of a real kintone before the event. It runs the exercise's own code.

    … | python3 tools/preflight.py          log in as both users, change nothing
    … | python3 tools/preflight.py --full   also build one app, repair it, compare the faces

The login JSON comes in on stdin, so it stays out of files and of the command line.
--full leaves its app in kintone: there is no public API that deletes an app.
"""
import pathlib
import secrets
import sys
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import serve


def preflight(module, full=False, log=print, wait=1):
    place = module.tenant()
    if not place:
        raise module.Problem("there is no kintone login to check")
    for role in ("manager", "staff"):
        module.kintone(place, place[role], "GET", "apps.json", {"limit": 1})
        log(f"ok   {place[role][0]} can log in")
    if not full:
        return

    def look(ticket, action="look"):
        view = module.play({"do": action, "ticket": ticket})
        if view["phase"] == "failed":
            raise module.Problem(f"the app was not prepared: {view['failure']}")
        return view

    view = look(None)
    while view["phase"] == "preparing":
        time.sleep(wait)
        view = look(view["ticket"])
    app = module.unseal(view["ticket"])["app"]
    log(f"ok   app {app} is ready. Open its settings in a browser once: {view['settingsUrl']}")

    def change(path, **body):
        module.kintone(place, place["manager"], "PUT", path, body={"app": app, **body})

    def publish():
        boss, query = place["manager"], {"apps[0]": app}
        module.kintone(place, boss, "POST", "preview/app/deploy.json", body={"apps": [{"app": app}]})
        while True:
            answer = module.kintone(place, boss, "GET", "preview/app/deploy.json", query)
            status = answer["apps"][0]["status"]
            if status == "SUCCESS":
                return
            if status != "PROCESSING":
                raise module.Problem(f"publish {status}")
            time.sleep(wait)

    view = look(view["ticket"], "start")
    stages = (
        ("as delivered", None, "leak, risk, nameless, listed"),
        ("published", lambda: None, "fine, risk, nameless, listed"),
        (
            "deleting taken away",
            lambda: change("preview/app/acl.json", rights=module.app_rights(place, False)),
            "fine, fine, nameless, listed",
        ),
        (
            "names restored",
            lambda: change("preview/field/acl.json", rights=module.field_rights(place, module.PHONE)),
            "fine, fine, fine, listed",
        ),
        (
            "everything fixed",
            lambda: change("preview/record/acl.json", rights=module.record_rights(place, False)),
            "fine, fine, fine, fine",
        ),
    )
    for name, repair, expected in stages:
        if repair:
            repair()
            publish()
        view = look(view["ticket"])
        given = ", ".join(view["people"].values())
        if ("code" in view) != (name == "everything fixed"):
            raise module.Problem(f'"{name}": unexpected code availability')
        if given != expected:
            raise module.Problem(f'"{name}": expected {expected}; kintone gave {given}')
        log(f"ok   {name}: {given}")
    log(f"--   delete app {app} by hand when you no longer need it")


if __name__ == "__main__":
    module = serve.load(secrets.token_hex(16))
    try:
        given = module.checked_tenant(sys.stdin.read())
        module.tenant = lambda: given
        preflight(module, "--full" in sys.argv)
    except module.Problem as problem:
        sys.exit(f"NG   {problem}")

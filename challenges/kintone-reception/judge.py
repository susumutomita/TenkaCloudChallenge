"""Pure observations of fictional rows. No external app or user data."""
from dataclasses import dataclass


@dataclass(frozen=True)
class Guest:
    key: str
    phone: str
    surprise: bool = False


ROSTER = (Guest("sakura", "090-0000-0001"), Guest("itsuki", "090-0000-0002"),
          Guest("nagi", "090-0000-0004", True))


@dataclass(frozen=True)
class Observation:
    guest: Guest
    visible: bool
    named: bool
    number: bool
    check_in: bool
    removable: bool


def judge(opened, rows):
    if tuple(row.guest for row in rows) != ROSTER:
        # A changed fixture cannot establish what the original settings protect.
        return None
    regular = [r for r in rows if not r.guest.surprise]
    attendance = opened and all(r.visible and r.check_in for r in regular)
    desk = ("closed" if not opened else
            "queue" if not all(r.visible and r.named for r in regular) else
            "stuck" if not attendance else "welcome")
    safe = attendance and not any(r.removable for r in rows)
    results = [
        ("news", not any(r.visible and r.guest.surprise for r in rows)),
        (desk, desk == "welcome"),
        ("empty" if attendance else "blocked", safe),
        ("call", not any(r.visible and r.number for r in rows)),
    ]
    return dict(events=results, complete=all(ok for _, ok in results))


def simulate(settings, roster=ROSTER):
    # These booleans only describe a story. They grant no capabilities.
    rows = []
    for guest in roster:
        visible = settings["open"] and (not guest.surprise or settings["special"])
        rows.append(Observation(
            guest, visible, visible and settings["name"], visible and settings["phone"],
            visible and settings["edit"] and settings["arrival"],
            visible and settings["delete"]))
    return dict(
        result=judge(settings["open"], rows),
        desk=[[r.guest.key if r.named else None, r.guest.surprise,
               r.guest.phone if r.number else None, r.check_in, r.removable]
              for r in rows if r.visible],
        admin=[[g.key, g.surprise, g.phone, True, True] for g in roster])


INITIAL = dict(open=True, edit=True, delete=True, special=True, name=False,
               phone=True, arrival=True)

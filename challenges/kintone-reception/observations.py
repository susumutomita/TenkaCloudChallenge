"""Read-only adapter for snapshots from the pinned, local TLS fixture."""
from dataclasses import dataclass

from judge import Guest, ROSTER
from lifecycle import Identity


@dataclass(frozen=True)
class App:
    owner: Identity
    app_id: str

    @classmethod
    def from_report(cls, data):
        owner = Identity(data["team"], data["origin"], data["creator"], data["id"],
                         data["default_thread_id"])
        if not all(isinstance(x, str) and x for x in (*vars(owner).values(), data["app_id"])):
            raise ValueError("missing fixture identity")
        return cls(owner, data["app_id"])

    def roster(self, data):
        if (App.from_report(data) != self or data["space"] is not True
                or data["app"] is not True or data["instances"] != 2
                or len(data["ids"]) != len(data["rows"])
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

    def removal(self, data, attempt):
        """A missing field, generic error or empty result is never proof of deletion."""
        try:
            if App.from_report(data) != self:
                return "identity_mismatch"
            if (type(data["deletes"]) is not int or data["deletes"] != attempt
                    or type(data["instances"]) is not int):
                return "unknown"
            if data["space"] is True or data["app"] is True:
                return "still_present"
            if (data["deleted"] is True and data["space"] is False
                    and data["app"] is False and data["instances"] == 0
                    and data["rows"] is None and data["ids"] is None):
                return "confirmed_absent"
        except (KeyError, TypeError, ValueError):
            pass
        return "unknown"

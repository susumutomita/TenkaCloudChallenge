"""Independent role readbacks over a fixed synthetic roster, with no live APIs."""
from dataclasses import replace

from host.reader import Identity
from host.roles import Original, Publication, Reads, RoleJudge, View, Visible
from judge import ROSTER

OWNER = Identity("blue", 42, "organizer", 1)
IDS = ("20", "21", "22")


def desk(publication, fixes, ids=IDS):
    private_guest, named, protected, private_phone = fixes
    rows = tuple(Visible(key, guest.key if named else None,
                         None if private_phone else guest.phone, True, not protected)
                 for key, guest in zip(ids, ROSTER, strict=True)
                 if not (private_guest and guest.surprise))
    return View(publication, "hinata", rows, True, True)


class Fixture:
    def __init__(self, identity=OWNER, revision=1, ids=IDS, roster=ROSTER):
        self.current = Publication(identity, revision)
        self.admin = View(self.current, "setup", tuple(
            Original(key, guest) for key, guest in zip(ids, roster, strict=True)), True, True)
        self.reception = desk(self.current, (False,) * 4, ids)
        self.draft = None
        self.reads = Reads(lambda: self.current, lambda: self.admin, lambda: self.reception)
        self.service = RoleJudge(identity, ids, self.reads)

    def show_publication(self, revision, fixes):
        # The test coordinator advances the fixture. The reader sees no mutator.
        self.current = replace(self.current, revision=revision)
        self.admin = replace(self.admin, publication=self.current)
        self.reception = desk(self.current, fixes, self.service.ids)

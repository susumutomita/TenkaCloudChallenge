"""Explicit offline rehearsal, separate from the participant and team runtimes."""
from pathlib import Path
from tempfile import TemporaryDirectory

from infra.cleanup import Blocked, End, destroy, retire_team
from infra.runtime import Dispatcher, Request
from infra.s3_store import S3Store
from test.final_sdk import FinalSDK
from test.storage import SCOPE
from test.test_destroy import GREEN
from test.test_dispatch import FixedActions


def main():
    with TemporaryDirectory() as directory:
        sdk = FinalSDK(Path(directory))
        end = End(True, True, True, True)

        def create(scope):
            actions = FixedActions(scope)
            store = S3Store(sdk, scope, actions.target)
            dispatcher = Dispatcher(store, actions, lambda: 10, lambda: 900000)
            if dispatcher.handle(Request(scope, "create", 1)).status != "ready":
                raise RuntimeError("unconfirmed synthetic setup")
            return dispatcher

        def retire(dispatcher):
            store = dispatcher.store
            if dispatcher.handle(Request(store.scope, "delete", 2)).status != "removed":
                raise RuntimeError("unconfirmed synthetic teardown")
            return retire_team(store, store.read())

        blue, green = create(SCOPE), create(GREEN)
        first = retire(blue)
        try:
            destroy(blue.store, end, (first,))
        except Blocked as error:
            if error.teams != (GREEN.team,) or sdk.deleted or not sdk.present:
                raise
            print("Synthetic preflight.", error)
        else:
            raise RuntimeError("unfinished team was missed")
        last = retire(green)
        if not sdk.present or destroy(blue.store, end, (first, last)) != "removed" or sdk.present:
            raise RuntimeError("unconfirmed simulated result")
        print("Synthetic organizer rehearsal passed. No AWS client or real bucket used.")


if __name__ == "__main__":
    main()

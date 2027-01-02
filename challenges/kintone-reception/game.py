"""One immutable synthetic deployment per local server. No team selector on the wire."""
from dataclasses import dataclass, field, replace
from secrets import token_hex

from judge import INITIAL, ROSTER, Guest, simulate
from lifecycle import Identity, State, apply_finish, apply_start, publish

COSTS = (10, 15, 25)
WRONG = 5
HELP = (
    ("保存だけでは届きません。今の名簿に反映されたか確かめましょう。",
     "Saving alone does not change the list. Check whether your changes were applied."),
    ("アプリは名簿全体、レコードは1人ぶん、フィールドは項目ごとに、できることを決めます。",
     "App permissions cover the whole list, records cover individual guests, and fields cover items within a row."),
    ("事件を1つ選び、ひなたさんと自分の表を見比べましょう。設定を1つ変えて保存し、アプリを更新して、変わったところを探しましょう。",
     "Pick one incident. Compare the two lists, change one setting, save and update the app. Check what changed."),
)


@dataclass(frozen=True)
class Game:
    state: State
    phrase: str = field(repr=False)
    draft: tuple[bool, ...] = tuple(INITIAL.values())
    revision: int = 0
    hints: frozenset[int] = frozenset()
    wrong: int = 0
    solved: bool = False
    roster: tuple[Guest, ...] = ROSTER

    @property
    def points(self):
        return max(0, 100 - sum(COSTS[i] for i in self.hints) - WRONG * self.wrong)


def deploy(owner=None, roster=ROSTER):
    if owner is None:
        team = token_hex(12)
        owner = Identity(team, "local", "fixture", "space-" + team, "thread-" + team)
    return Game(apply_finish(apply_start(State(owner)), 1), "TC{" + token_hex(16) + "}", roster=roster)


def as_dict(values):
    return dict(zip(INITIAL, values, strict=True))


def response(game):
    if game.state.phase in ("remove_failed", "removed"):
        return {"lifecycle": game.state.phase}
    if game.state.app is None:
        return None
    live = as_dict(game.state.published)
    out = simulate(live, game.roster)
    if out["result"] is None:
        return None
    out.update(settings=live, draft=as_dict(game.draft), revision=game.revision,
               points=game.points, solved=game.solved, costs=COSTS,
               hints={i: HELP[i] for i in game.hints},
               wrong=game.wrong)
    if out["result"]["complete"] and not game.solved:
        out["phrase"] = game.phrase
    return out


def step(game, command):
    if command == "read":
        return game
    if (not isinstance(command, dict) or set(command) != {"action", "revision", "value"}
            or type(command["revision"]) is not int):
        raise ValueError
    # A lost response or another tab may replay an old command. Never charge twice.
    if command["revision"] != game.revision or game.state.app is None:
        return game
    action, value = command["action"], command["value"]
    if action == "save" and isinstance(value, dict):
        if value.keys() != INITIAL.keys() or any(type(v) is not bool for v in value.values()):
            raise ValueError
        game = replace(game, draft=tuple(value[k] for k in INITIAL))
    elif action == "publish" and value is None:
        game = replace(game, state=publish(game.state, game.state.app, as_dict(game.draft)))
    elif action == "reset" and value is None:
        pending = apply_start(game.state)
        game = replace(game, state=apply_finish(pending, pending.generation),
                       draft=tuple(INITIAL.values()))
    elif action == "hint" and type(value) is int and value in range(len(COSTS)):
        if not game.solved:
            game = replace(game, hints=game.hints | {value})
    elif action == "submit" and isinstance(value, str) and value.strip():
        if not game.solved:
            current = response(game)
            if current is None:
                return game
            if current["result"]["complete"] and value.strip() == game.phrase:
                game = replace(game, solved=True)
            else:
                game = replace(game, wrong=game.wrong + 1)
    else:
        raise ValueError
    return replace(game, revision=game.revision + 1)

def exchange(game, command):
    updated = step(game, command)
    payload = response(updated)
    if payload and isinstance(command, dict) and command["action"] == "submit":
        payload.pop("phrase", None)
    return updated, payload

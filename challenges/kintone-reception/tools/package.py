"""Build an inert, unregistered contract preview under a new private directory."""
import json
from pathlib import Path
from tempfile import mkdtemp
from zipfile import ZIP_DEFLATED, ZipFile

from game import COSTS, HELP, WRONG
from host.entry import script
from tools.build import LIMIT, ROOT, stack


def assemble(directory):
    scoring = {
        "cfnTemplate": "template.yaml",
        "i18n": {"en": {"hints": [{"id": f"hint-{i}", "content": hint[1]}
                                   for i, hint in enumerate(HELP, 1)]}},
        "scoring": {
            "kind": "flag", "flagOutputKey": "ReceptionCode",
            "points": 100, "wrongAnswerPenalty": WRONG,
            "hints": [{"id": f"hint-{i}", "content": hint[0], "penalty": cost}
                      for i, (hint, cost) in enumerate(zip(HELP, COSTS, strict=True), 1)],
        },
    }
    template = json.loads(stack())
    # The trusted custom resource must return the stable per-deployment answer.
    # The blocked handler cannot currently supply that CloudFormation response.
    answer = {"Fn::GetAtt": ["Reception", "ReceptionCode"]}
    template["Resources"]["Judge"]["Properties"]["Environment"] = {
        "Variables": {"RECEPTION_CODE": answer}}
    template["Outputs"] = {"ReceptionCode": {"Value": answer}}
    raw = json.dumps(template, indent=2).encode()
    if len(raw) > LIMIT:
        raise ValueError("template size exceeded")
    (directory / "template.yaml").write_bytes(raw)
    (directory / "scoring-fragment.json").write_text(json.dumps(scoring, ensure_ascii=False, indent=2))
    (directory / "reception.js").write_text(script())
    with ZipFile(directory / "internal-adapters.zip", "x", ZIP_DEFLATED) as package:
        for name in ("infra/runtime.py", "infra/handlers.py", "infra/s3_store.py",
                     "host/reader.py", "host/roles.py", "judge.py"):
            package.write(ROOT / name, name)
        for name in ("host", "infra"):
            package.writestr(name + "/__init__.py", "")


if __name__ == "__main__":
    destination = Path(mkdtemp(prefix="reception-disabled-"))
    assemble(destination)
    print("Disabled local preview only.", destination)

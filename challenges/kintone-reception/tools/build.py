"""Generate a blocked CloudFormation design and a separate inert test bundle."""
import argparse
import base64
import json
from pathlib import Path
import zlib

ROOT = Path(__file__).resolve().parents[1]
BUNDLE = ROOT / "test" / "local-bundle.json"
STACK = ROOT / "template.yaml"
BUCKET = ROOT / "infra" / "state.yaml"
LIMIT = 51_200
SOURCES = ("local.py", "game.py", "judge.py", "lifecycle.py", "observations.py",
           "operations.py", "test/terraform/reception.tf.in")
ASSETS = ("index.html", "style.css", "panel.js", "view.js")


def built():
    # JSON is a YAML subset. Keep handler sources readable and compress web assets only.
    mock = {
        "Format": "reception-local-fixture-v1",
        "Description": "Local loopback test data only. Not a CloudFormation stack.",
        "Entry": "local.py",
        "Sources": {name: (ROOT / name).read_text().splitlines(keepends=True)
                    for name in SOURCES},
        "WebZlibBase64": {
            name: base64.b64encode(zlib.compress((ROOT / "web" / name).read_bytes(), 9)).decode()
            for name in ASSETS
        },
    }
    data = (json.dumps(mock, indent=2, ensure_ascii=True) + "\n").encode("ascii")
    if len(data) > LIMIT:
        raise ValueError(f"mock template would exceed {LIMIT} bytes")
    return data


def stack():
    template = json.loads((ROOT / "infra/team.json.in").read_bytes())
    for name, source in [("Lifecycle", "runtime.py"), ("Judge", "judge_handler.py")]:
        code = template["Resources"][name]["Properties"]["Code"]
        if code != {"ZipFile": "__" + name.upper() + "__"}:
            raise ValueError("unexpected inline code slot")
        code["ZipFile"] = (ROOT / "infra" / source).read_text()
    return (json.dumps(template, indent=2) + "\n").encode("ascii")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for path, data in ((BUNDLE, built()), (STACK, stack()), (BUCKET, BUCKET.read_bytes())):
        if len(data) > LIMIT:
            raise SystemExit(f"{path.name} exceeds {LIMIT} bytes")
        json.loads(data)
        if path != BUCKET and not args.check:
            path.write_bytes(data)
        elif not path.is_file() or path.read_bytes() != data:
            raise SystemExit(f"Stale {path.name}. Run python3 tools/build.py")
        print(f"{path.relative_to(ROOT)} {len(data)} / {LIMIT} bytes")

"""Reproducible mock-only data bundle. No deployable CloudFormation Resources."""
import argparse
import base64
import json
from pathlib import Path
import zlib

ROOT = Path(__file__).resolve().parents[1]
TEMPLATE = ROOT / "template.yaml"
LIMIT = 51_200
SOURCES = ("local.py", "game.py", "judge.py", "lifecycle.py", "observations.py",
           "operations.py", "test/terraform/reception.tf.in")
ASSETS = ("index.html", "style.css", "view.js")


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


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    data = built()
    if args.check:
        if not TEMPLATE.is_file() or TEMPLATE.read_bytes() != data:
            raise SystemExit("Stale mock template. Run python3 tools/build.py")
    else:
        TEMPLATE.write_bytes(data)
    print(f"Local mock template.yaml {len(data)} / {LIMIT} bytes")

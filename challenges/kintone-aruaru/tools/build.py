#!/usr/bin/env python3
"""Copy app/ into template.yaml, so the stack needs no bucket, image or build step.

    python3 tools/build.py          rewrite template.yaml
    python3 tools/build.py --check  fail when template.yaml is out of date

The function goes in as readable source. The page goes in compressed, because CloudFormation
takes at most 51,200 bytes of template. Everything is ASCII: other characters do not always survive.
"""
import ast
import base64
import hashlib
import io
import pathlib
import re
import sys
import tokenize

ROOT = pathlib.Path(__file__).resolve().parent.parent
TEMPLATE = ROOT / "template.yaml"
LIMIT = 51_200


def page():
    def read(name):
        lines = (ROOT / "app" / name).read_text("utf-8").splitlines()
        return "".join(line.strip() + "\n" for line in lines if line.strip())

    script = f"\n{read('text.js')}{read('page.js')}"
    digest = base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
    policy = (
        f"default-src 'none'; script-src 'sha256-{digest}'; style-src 'unsafe-inline'; "
        "connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'"
    )
    head = (
        f'<meta http-equiv="Content-Security-Policy" content="{policy}" />\n'
        f"<style>\n{read('page.css')}</style>\n</head>"
    )
    html = read("page.html").replace("</head>", head)
    return html.replace("</body>", f'<script type="module">{script}</script>\n</body>')


def pack(data):
    """Replace repeats of 4 to 131 bytes by a pointer back. unpack() in app/index.py undoes it."""
    out, plain, seen, at = bytearray(), bytearray(), {}, 0

    def flush():
        for start in range(0, len(plain), 127):
            run = plain[start : start + 127]
            out.extend([len(run), *run])
        plain.clear()

    while at < len(data):
        size, back = 0, 0
        for start in reversed(seen.get(data[at : at + 4], [])[-200:]):
            length = 4
            while length < 131 and data[start + length : start + length + 1] == data[at + length : at + length + 1] != b"":
                length += 1
            if length > size and at - start < 65_536:
                size, back = length, at - start
        if size:
            flush()
            out.extend([size + 124, back >> 8, back & 255])
        else:
            plain.append(data[at])
        for step in range(at, at + (size or 1)):
            seen.setdefault(data[step : step + 4], []).append(step)
        at += size or 1
    flush()
    return base64.b85encode(bytes(out)).decode()


def compact(text):
    """Keep executable Python as source, without comments, docstrings or continuation lines."""
    tree = ast.parse(text)
    lines = text.splitlines()
    for node in ast.walk(tree):
        if isinstance(node, (ast.Module, ast.FunctionDef, ast.ClassDef)) and ast.get_docstring(node):
            doc = node.body.pop(0)
            for i in range(doc.lineno - 1, doc.end_lineno):
                lines[i] = ""
    # Only NEWLINE ends a logical statement. NL inside brackets can become a space.
    result, parts = [], []
    for token in tokenize.generate_tokens(io.StringIO("\n".join(lines) + "\n").readline):
        if token.type == tokenize.COMMENT:
            lines[token.start[0] - 1] = token.line[:token.start[1]]
        if token.type in (tokenize.NL, tokenize.NEWLINE):
            line = lines[token.start[0] - 1]
            if line.strip():
                if not parts:
                    indent = (len(line) - len(line.lstrip())) // 4
                parts.append(line.strip())
            if token.type == tokenize.NEWLINE:
                result.append("  " * indent + " ".join(parts))
                parts.clear()
    code = "\n".join(result)
    if ast.dump(ast.parse(code)) != ast.dump(tree):
        raise ValueError("compaction changed the function")
    return code


def source():
    """app/index.py with the page inside, in ASCII."""
    packed = pack(page().encode())
    text = compact((ROOT / "app" / "index.py").read_text("utf-8"))
    text, count = re.subn(r'^PAGE = "".*$', lambda _: f'PAGE = "{packed}"', text, flags=re.M)
    assert count == 1
    return text.encode("ascii", "backslashreplace").decode()


def built():
    head, rest = TEMPLATE.read_text("ascii").split("        ZipFile: |\n", 1)
    # The function ends where the indentation does.
    tail = re.search(r"^ {0,9}\S", rest, re.M)
    code = "".join(f"          {line}".rstrip() + "\n" for line in source().splitlines())
    return f"{head}        ZipFile: |\n{code}\n{rest[tail.start():]}"


if __name__ == "__main__":
    text = built()
    if len(text) > LIMIT:
        sys.exit(f"template.yaml would be {len(text)} bytes; CloudFormation takes {LIMIT}")
    if "--check" not in sys.argv:
        TEMPLATE.write_text(text, "ascii")
    elif text != TEMPLATE.read_text("ascii"):
        sys.exit("template.yaml is out of date: run python3 tools/build.py")
    print(f"template.yaml: {len(text)} of {LIMIT} bytes")

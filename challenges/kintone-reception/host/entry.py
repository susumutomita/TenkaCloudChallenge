"""Build the local-only list script from shared presentation assets in memory."""
import json
from pathlib import Path


def script():
    host = Path(__file__).parent
    web = host.parent / "web"
    css = (web / "style.css").read_text().replace(":root {", ":host {").replace("body {", ":host {")
    css += """
    :host {display:block;background:transparent}
    main {max-width:none;margin:0 0 18px;padding:20px 24px}
    .guide {margin-top:18px;padding:14px 18px;background:#f0f6f4;border-radius:10px}
    .guide h2,.line h2 {margin:0}
    .guide button {float:right;margin:4px 0 8px 20px}
    .guide ol {margin:8px 0}
    .note {margin:16px 0 8px}
    .line strong {border-radius:20px;padding:5px 14px;background:var(--sand);color:var(--amber)}
    @media(max-width:700px){
      main {padding:14px 12px}
      .guide {padding:12px}
      .guide button {float:none;margin:8px 0}
      .line {gap:5px}
      .line strong {padding:3px 8px;font-size:12px}
      .line h2 {margin-top:14px}
    }
    """
    return ("(() => {\n" + (web / "panel.js").read_text() +
            "\nconst panelCSS = " + json.dumps(css) + ";\n" +
            (host / "index.js").read_text() + "\n})();")

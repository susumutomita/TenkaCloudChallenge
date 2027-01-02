"""Exact synthetic desktop artifact shared by the overlay and Chromium."""
from hashlib import sha256
from pathlib import Path

from host.entry import script

PANEL_SHA256 = "3eca0a86922d15bf0267944381286c26452e06c6cd81513b0670a2e61fb61931"


def verified_panel(checkpoint=None):
    expected = script().encode("utf-8")
    if sha256(expected).hexdigest() != PANEL_SHA256:
        raise ValueError("unreviewed desktop panel")
    if checkpoint is None:
        return expected
    if checkpoint not in ("created", "restored"):
        raise ValueError("unknown readback checkpoint")
    path = Path(f"blue-{checkpoint}.js")
    if path.is_symlink() or not path.is_file() or path.stat().st_size != len(expected):
        raise ValueError("invalid readback file")
    data = path.read_bytes()
    if data != expected:
        raise ValueError("unexpected desktop script")
    return data

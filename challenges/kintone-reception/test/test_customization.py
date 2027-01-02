from contextlib import chdir
from pathlib import Path
import re
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from test.customization import verified_panel


class DesktopPanelTests(unittest.TestCase):
    def test_fixed_destinations_and_no_access_inputs(self):
        source = verified_panel().decode("utf-8")
        self.assertEqual(re.findall(r'https?://[^"\s]+', source), ["http://127.0.0.1:8092"])
        self.assertEqual(re.findall(r'location\.assign\((.*?)\)', source),
                         ['"/k/admin/app/settings?app=42"'])
        self.assertNotRegex(source, r"(?i)authorization|password|api[_-]?token|cookie|TC\{|"
                                    r"fetch\(|XMLHttpRequest|WebSocket|\.proxy\(|sendBeacon|"
                                    r"eval\(|new Function|child_process|postMessage|localStorage")

    def test_no_unreviewed_build_or_unconfirmed_readback(self):
        raw = verified_panel()
        with patch("test.customization.script", return_value=raw.decode() + " "):
            with self.assertRaises(ValueError):
                verified_panel()
        with TemporaryDirectory() as directory, chdir(directory):
            with self.assertRaises(ValueError):
                verified_panel("other")
            with self.assertRaises(ValueError):
                verified_panel("created")
            path = Path("blue-created.js")
            path.write_bytes(raw)
            self.assertEqual(verified_panel("created"), raw)
            Path("blue-restored.js").symlink_to(path)
            with self.assertRaises(ValueError):
                verified_panel("restored")
            path.write_bytes(raw[:-1] + b" ")
            with self.assertRaises(ValueError):
                verified_panel("created")

import base64
import json
import unittest
import zlib

from game import deploy
from local import FILES
from tools.build import ASSETS, LIMIT, ROOT, SOURCES, TEMPLATE, built


class BundleTests(unittest.TestCase):
    def test_fixed_sources_are_current_and_inert(self):
        data = TEMPLATE.read_bytes()
        self.assertEqual(data, built())
        self.assertLessEqual(len(data), LIMIT)
        bundle = json.loads(data)
        self.assertEqual(set(bundle), {"Format", "Description", "Entry", "Sources",
                                       "WebZlibBase64"})
        self.assertEqual(bundle["Entry"], "local.py")
        self.assertEqual(set(bundle["Sources"]), set(SOURCES))
        for name, lines in bundle["Sources"].items():
            self.assertEqual("".join(lines).encode(), (ROOT / name).read_bytes())
        self.assertNotIn(deploy().phrase.encode(), data)

    def test_web_assets_round_trip_without_server_sources(self):
        bundle = json.loads(TEMPLATE.read_bytes())
        self.assertEqual(set(bundle["WebZlibBase64"]), set(ASSETS))
        self.assertEqual(set(ASSETS), {name for name, _ in FILES.values()})
        for name, encoded in bundle["WebZlibBase64"].items():
            raw = zlib.decompress(base64.b64decode(encoded, validate=True))
            self.assertEqual(raw, (ROOT / "web" / name).read_bytes())
            self.assertNotIn(b"TC{", raw)

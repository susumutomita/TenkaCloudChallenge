import unittest

from test.terraform.release_artifact import archive_name, verified_binary


class ReleaseArtifactTests(unittest.TestCase):
    def test_pinned_names(self):
        for arch in ("amd64", "arm64"):
            self.assertEqual(archive_name(arch), f"terraform-provider-kintone_0.1.0_linux_{arch}.zip")
        with self.assertRaises(ValueError):
            archive_name("unknown")

    def test_nonrelease_bytes_fail_before_unpacking(self):
        for arch in ("amd64", "arm64"):
            for data in (b"", b"PK\x03\x04", b"synthetic"):
                with self.assertRaisesRegex(ValueError, "archive digest mismatch"):
                    verified_binary(data, arch)

"""Verify only the owner-pinned v0.1.0 release artifacts; never execute them."""
from hashlib import sha256
from io import BytesIO
from zipfile import ZipFile

VERSION = "0.1.0"
MEMBER = "terraform-provider-kintone_v0.1.0"
PINS = {
    "amd64": ("474d047a40b822b933b7720d5a6e4da42510a2d1cd55a6fcc011d105226e38e0",
              "abe8ecad18bfe5a0eacca406f87d21eb287ae68a95ac23f8b19d47a918e86529", 62),
    "arm64": ("be8ce7df896392e42aad713bd1014dfbd11ba75507a2f530d1d5c7d49de85c49",
              "ccadbb5a329f89b83b51cd7eb9077a19f12e7804ec09a89a39d2024abff688aa", 183),
}


def archive_name(arch):
    if arch not in PINS:
        raise ValueError("unsupported provider architecture")
    return f"terraform-provider-kintone_{VERSION}_linux_{arch}.zip"


def verified_binary(data, arch):
    archive_name(arch)
    archive_digest, binary_digest, machine = PINS[arch]
    if type(data) is not bytes or len(data) > 32 * 1024 * 1024 or sha256(data).hexdigest() != archive_digest:
        raise ValueError("provider archive digest mismatch")
    with ZipFile(BytesIO(data)) as release:
        if sorted(release.namelist()) != sorted([MEMBER, "LICENSE", "THIRD_PARTY_NOTICES.md"]):
            raise ValueError("unexpected provider archive members")
        if release.getinfo(MEMBER).file_size > 32 * 1024 * 1024:
            raise ValueError("provider executable exceeds size limit")
        binary = release.read(MEMBER)
    if (sha256(binary).hexdigest() != binary_digest or binary[:6] != b"\x7fELF\x02\x01"
            or int.from_bytes(binary[18:20], "little") != machine):
        raise ValueError("provider executable digest or architecture mismatch")
    return binary

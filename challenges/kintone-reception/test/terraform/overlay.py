"""Prepare a Go test overlay for the pinned checkout. Does not launch any process."""
from base64 import b64encode
from hashlib import sha256
import json
import sys
from pathlib import Path
from tempfile import mkdtemp
from release_artifact import archive_name, verified_binary, PINS


def pinned(path, digest):
    data = path.read_bytes()
    if sha256(data).hexdigest() != digest:
        raise ValueError(f"Unexpected fixture: {path.name}")
    return data.decode()


if (set(sys.argv[1:]) - {"--browser", "--head", "--final", "--release"}
        or sum(x in sys.argv for x in ("--head", "--final", "--release")) > 1):
    raise ValueError("select at most one provider revision or --release, optionally with --browser")
final_source = "--final" in sys.argv or "--release" in sys.argv
checkout = Path("/tmp/provider1029-head" if "--head" in sys.argv else "/tmp/provider1029")
revision = ("0601d4748bef14a5b66bdd680e2cb289a0e6e6cc" if "--head" in sys.argv else
            "9d3a11056ba97d6a63000a3d9deb74d0edc51681")
if final_source:
    checkout = Path("/tmp/provider1029-final")
    revision = "6b2b300511b59b621aa419ad73c742afba85999e"
if (checkout / ".git/HEAD").read_text().strip() != revision:
    raise ValueError("Expected a detached checkout at the pinned revision")
source = checkout / "internal/provider/managed_app_cli_test.go"
test = pinned(source, "e916a411129abcdc5fa266355d04b4b7f4c4e43edb9e2f3402babd1ea809be76"
              if final_source else "f15a57708dca3266a5d8c2faf13001b675149bf7aebd1519b1fd1669767f3148")
config = pinned(Path(__file__).with_name("reception.tf.in"),
                "4d9e05239b50be826de9799d974185a5a07116febac28b1508d003467dda45da")

# Preserve the upstream mock's ownership checks, CLI assertions and marker scans.
# Adapt its readback schema and its synthetic fixture only, in a private copy.
test = test.replace('"title": "SINGLE_LINE_TEXT", "category":',
                    '"title": "SINGLE_LINE_TEXT", "phone": "SINGLE_LINE_TEXT", "category":')
target = 'put("main.tf.json", maintainerFixtureJSON(t, "operator", "10", "TC-PROVIDER-ACCEPT-SYNTHETIC"))'
fixture = '''
        port, err := strconv.Atoi(strings.TrimPrefix(server.URL, "https://127.0.0.1:"))
        if err != nil || port < 1 || port > 65535 {
            t.Fatal("expected a local TLS fixture")
        }
        put("main.tf", []byte(strings.Replace(`''' + config + '''`, "__PORT__", strconv.Itoa(port), 1)))
'''
test = test.replace(target, fixture)
test = test.replace('if maintainerFixture {\n\t\trun(0, "destroy"', '''if maintainerFixture {
        mu.Lock()
        if len(records) != 3 || string(records[2]["title"].Value) != `"Nagi"` {
            t.Error("expected reception roster")
        }
        mu.Unlock()
        run(0, "destroy"''')
tools = Path(__file__).with_name("tools.go.in").read_text()
build, digest = (("latest", "97c145d3c7685904307d87aee2afeb8b1100d6e99183e7929f5bf67a3d983a60")
                 if "--head" in sys.argv else
                 ("bin", "0a1f6ef01d02e8a3611226cff048b578964e8b0ec909ba5f78e41d3a3307a215"))
if "--final" in sys.argv:
    build, digest = "final", "f9323d715d46e210b511790e6b1a2f154accd6a3eb2a7321ea23646f3666068a"
if "--release" in sys.argv:
    # This harness runs Linux amd64 only. The other architecture is verified separately.
    from platform import machine, system
    if (system(), machine()) != ("Linux", "x86_64"):
        raise ValueError("release fixture requires Linux amd64")
    root = Path("/tmp/reception-tools")
    archive = root / "archives" / archive_name("amd64")
    if archive.is_symlink() or not archive.is_file() or archive.stat().st_size > 32 * 1024 * 1024:
        raise ValueError("expected the fixed release archive in the private fixture directory")
    payload = verified_binary(archive.read_bytes(), "amd64")
    destination = root / "release"
    destination.mkdir(mode=0o700, exist_ok=True)
    if destination.is_symlink() or not destination.is_dir():
        raise ValueError("expected a private release directory")
    target = destination / "terraform-provider-kintone"
    if target.is_symlink():
        raise ValueError("unexpected provider executable link")
    if target.exists():
        if not target.is_file() or target.read_bytes() != payload:
            raise ValueError("existing release executable differs")
    else:
        with target.open("xb") as output:
            output.write(payload)
        target.chmod(0o700)
    build, digest = "release", PINS["amd64"][1]
test = test.replace('import (', 'import (\n"crypto/sha256"\n"slices"', 1)
start = test.index('terraform, provider := os.Getenv("KINTONE_TEST_TERRAFORM")')
test = (test[:start] + tools.replace("__BUILD__", build).replace("__PROVIDER_SHA__", digest)
        + test[test.index("var mu sync.Mutex", start):])
test = test.replace('ctx, cancel := context.WithTimeout(context.Background(), time.Minute)', """
        check := slices.Equal(args, []string{"plan", "-detailed-exitcode"})
        if !check && !slices.Equal(args, []string{"plan", "-destroy", "-detailed-exitcode"}) &&
            !slices.Equal(args, []string{"apply", "-auto-approve"}) &&
            !slices.Equal(args, []string{"destroy", "-auto-approve"}) {
            t.Fatal("unexpected test action")
        }
        limit := 15*time.Second
        if want == -1 {
            if !check || !strings.HasPrefix(t.Name(), "TestReceptionBrowser/blue/") {
                t.Fatal("interruption only allowed during blue readback")
            }
            limit = 2*time.Second
        }
        ctx, cancel := context.WithTimeout(context.Background(), limit)
""")
test = test.replace('cmd.Dir = dir', """
        cmd.Dir = dir
        cmd.Cancel = func() error { return cmd.Process.Signal(os.Interrupt) }
        cmd.WaitDelay = 4*time.Second
""")
test = test.replace('if code != want {', """
        if want == -1 {
            if ctx.Err() != context.DeadlineExceeded || code != 1 {
                t.Fatal("expected graceful readback timeout")
            }
            return
        }
        if ctx.Err() != nil { t.Fatal("unexpected command timeout") }
        if code != want {""")
# The child receives only the test paths and the fixture values set by the upstream test.
test = test.replace('append(os.Environ(), "TF_CLI_CONFIG_FILE="',
                    'append([]string{"HOME="+dir}, "TF_CLI_CONFIG_FILE="')
out = Path(mkdtemp(prefix="reception-overlay-", dir="/tmp"))
if "--browser" in sys.argv:
    # Add a separate test. No lifecycle steps or commands come from the client.
    test += """
func TestReceptionBrowser(t *testing.T) {
    for _, name := range []string{"blue", "green", "cleanup", "unknown"} {
        t.Run(name, func(t *testing.T) {
            t.Parallel()
            t.Run("maintainer_synthetic_fixture", func(t *testing.T) {
                failure := ""
                if name != "blue" { failure = "records" }
                if name == "unknown" { failure = "app_create" }
                lost := name == "green" || name == "unknown"
                runManagedLifecycle(t, failure, lost, false, false, false, false)
            })
        })
    }
}
"""
    paired = Path(__file__).with_name("paired.go.in").read_text()
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    from test.customization import PANEL_SHA256, verified_panel

    override = pinned(Path(__file__).with_name("panel_override.tf.in"),
                      "0f65262a987fb59fc62ad0414442ae85151d3dee88e58d333359590d72a340e4")
    panel = Path(__file__).with_name("panel.go.in").read_text()
    panel = panel.replace("__PANEL_DIGEST__", PANEL_SHA256)
    panel = panel.replace("__PANEL_DATA__", b64encode(verified_panel()).decode("ascii"))
    panel = panel.replace('"__OVERRIDE__"', json.dumps(override))
    paired = paired.replace("__PANEL__", panel)
    # Observe existing responses without changing any response bytes or status.
    test = test.replace("var scripts, liveScripts []string", """
        var scripts, liveScripts []string
        var inspectedKey, servedKey string
        var servedPanel []byte""", 1)
    test = test.replace("shown, rev = liveScripts, liveRevision", """
                shown, rev = liveScripts, liveRevision
                if deployed && appExists && r.URL.Query().Get("app") == "42" && len(shown) == 1 {
                    inspectedKey = shown[0]
                }""", 1)
    test = test.replace("_, _ = w.Write(files[key].content)", """
                n, err := w.Write(files[key].content)
                if err == nil && n == len(files[key].content) && key == inspectedKey {
                    servedKey, servedPanel = key, slices.Clone(files[key].content)
                }""", 1)
    # Regenerate only trusted inputs when switching to a fresh directory.
    paired = paired.replace("__FIXTURE__", fixture)
    # Only this test uses the expanded mock (including cascading fixture deletion).
    test = test.replace('if failDelete && deletes == 1 {',
                        'if (failDelete && deletes == 1) || (strings.HasPrefix(t.Name(), "TestReceptionBrowser/blue/") && deletes <= 4) {')
    test = test.replace('deleted = true\n', 'deleted = true\n'
                        'if strings.HasPrefix(t.Name(), "TestReceptionBrowser/") { records, recordIDs, recordRevisions = nil, nil, nil }\n', 1)
    test = test.replace('server := httptest.NewTLSServer', """
        var pauseRead, observedPause bool
        server := httptest.NewTLSServer""", 1)
    test = test.replace('reply := func(v any)', """
        if pauseRead && r.Method == http.MethodGet {
            observedPause = true
            select {
            case <-r.Context().Done():
            case <-time.After(3*time.Second):
            }
            w.WriteHeader(http.StatusRequestTimeout)
            return
        }
        reply := func(v any)""", 1)
    marker = 'if failure != "" {\n\t\trun(1, "apply", "-auto-approve")'
    if test.count(marker) != 1:
        raise ValueError("missing lifecycle hook")
    test = test.replace(marker, 'if strings.HasPrefix(t.Name(), "TestReceptionBrowser/") {\n'
                        + paired.replace("__BRIDGE__", str(out)) + '\n}\n' + marker)
copy = out / source.name
copy.write_text(test)
overlay = out / "overlay.json"
overlay.write_text(json.dumps({"Replace": {str(source): str(copy)}}))
print(overlay)

"""Prepare a Go test overlay for the pinned checkout. Does not launch any process."""
from hashlib import sha256
import json
from pathlib import Path
from tempfile import mkdtemp


def pinned(path, digest):
    data = path.read_bytes()
    if sha256(data).hexdigest() != digest:
        raise ValueError(f"Unexpected fixture: {path.name}")
    return data.decode()


source = Path("/tmp/provider1029/internal/provider/managed_app_cli_test.go")
test = pinned(source, "f15a57708dca3266a5d8c2faf13001b675149bf7aebd1519b1fd1669767f3148")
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
test = test.replace('terraform, provider := os.Getenv("KINTONE_TEST_TERRAFORM"), os.Getenv("KINTONE_TEST_PROVIDER")',
                    '''if !strings.HasSuffix(t.Name(), "/maintainer_synthetic_fixture") {
            t.Fatal("unexpected fixture")
        }
        terraform, provider := "/tmp/reception-tools/terraform", "/tmp/reception-tools/bin/terraform-provider-kintone"''')
# The child receives only the test paths and the fixture values set by the upstream test.
test = test.replace('append(os.Environ(), "TF_CLI_CONFIG_FILE="',
                    'append([]string{"HOME="+dir}, "TF_CLI_CONFIG_FILE="')
out = Path(mkdtemp(prefix="reception-overlay-"))
copy = out / source.name
copy.write_text(test)
overlay = out / "overlay.json"
overlay.write_text(json.dumps({"Replace": {str(source): str(copy)}}))
print(overlay)

"""Opt-in smoke test: create and discard an explicitly isolated local Simulator.

Pass the filesystem path to a verified native TenkaCloudSimulator executable.
No user AWS environment, proxy, credentials file, or external endpoint is used.
"""

import argparse
import hashlib
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("simulator_binary", type=Path)
sim = parser.parse_args().simulator_binary.resolve(strict=True)
pack = Path(__file__).resolve().parent
region = "ap-northeast-1"
ext = "fiction-coldroom-check-2401"
print("simulator sha256", hashlib.sha256(sim.read_bytes()).hexdigest(), flush=True)
with tempfile.TemporaryDirectory(prefix="cold-native-") as temp:
    root = Path(temp)
    token = root / "token"
    store = root / "db.sqlite"
    with socket.socket() as server:
        server.bind(("127.0.0.1", 0))
        address = server.getsockname()[1]
    endpoint = f"http://127.0.0.1:{address}"
    base = {"PATH": os.environ["PATH"], "CI": "1", "AWS_EC2_METADATA_DISABLED": "true",
            "AWS_CONFIG_FILE": "/dev/null", "AWS_SHARED_CREDENTIALS_FILE": "/dev/null",
            "AWS_PAGER": "", "AWS_MAX_ATTEMPTS": "1"}
    proc = subprocess.Popen([str(sim), "--listen", f"127.0.0.1:{address}", "--state", str(store),
                             "--token-file", str(token)], cwd=root, env=base,
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        for _ in range(160):
            if proc.poll() is not None:
                raise RuntimeError("Local Simulator failed to start: " + proc.stderr.read().decode(errors="replace"))
            try:
                op = token.read_text().strip()
                opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
                with opener.open(urllib.request.Request(endpoint + "/_simulator/health",
                                 headers={"X-Simulator-Token": op}), timeout=1) as response:
                    if response.status == 200:
                        break
            except OSError:
                pass
            time.sleep(.05)
        else:
            raise RuntimeError("Simulator readiness failed")

        admin = {**base, "AWS_ACCESS_KEY_ID": "TCSIMOPERATOR", "AWS_SECRET_ACCESS_KEY": op}
        def aws(*args, env=admin, failure=False):
            result = subprocess.run(["aws", "--endpoint-url", endpoint, "--region", region, "--no-cli-pager",
                                     "--output", "json", *args], env=env, cwd=root,
                                    capture_output=True, text=True, timeout=160)
            if failure:
                assert result.returncode and "AccessDenied" in result.stderr, result.stderr
                return {}
            assert result.returncode == 0, result.stderr
            return json.loads(result.stdout) if result.stdout.strip() else {}
        assert aws("sts", "get-caller-identity")["Account"] == "999999999999"
        prefix = "tc-keep-it-cold-defense-smoke"
        keys = {"NamePrefix": prefix, "TenkaCloudAccountId": "999999999999", "ExternalId": ext}
        params = [f"ParameterKey={k},ParameterValue={v}" for k,v in keys.items()]
        stack = aws("cloudformation", "create-stack", "--stack-name", prefix,
                    "--template-body", "file://" + str(pack / "template.yaml"), "--capabilities",
                    "CAPABILITY_NAMED_IAM", "--parameters", *params)["StackId"]
        report = aws("cloudformation", "describe-stacks", "--stack-name", stack)["Stacks"][0]
        if report["StackStatus"] != "CREATE_COMPLETE":
            print(json.dumps(aws("cloudformation", "describe-stack-events", "--stack-name", stack)), flush=True)
        assert report["StackStatus"] == "CREATE_COMPLETE", report["StackStatus"]
        outputs = {x["OutputKey"]: x["OutputValue"] for x in report["Outputs"]}
        role = outputs["ParticipantViewerRoleArn"]
        session = aws("sts", "assume-role", "--role-arn", role,
                      "--role-session-name", "cold-player", "--external-id", ext,
                      "--duration-seconds", "900")["Credentials"]
        settings = {"FRIDGE_SIMULATOR_URL": endpoint, "FRIDGE_REGION": region,
                    "FRIDGE_PREFIX": outputs["FridgePrefix"]}
        part = {**base, **settings,
                "AWS_ACCESS_KEY_ID": session["AccessKeyId"],
                "AWS_SECRET_ACCESS_KEY": session["SecretAccessKey"],
                "AWS_SESSION_TOKEN": session["SessionToken"]}
        host = {**admin, **settings}
        assert aws("sts", "get-caller-identity", env=part)["Account"] == "000000000000"
        sys.path.insert(0, str(pack))
        from fridge import Simulator
        from organizer.match import Match, sample

        def player(*args):
            result = subprocess.run([sys.executable, str(pack / "fridge.py"), *args],
                                    env=part, cwd=root, capture_output=True, text=True, timeout=90)
            assert result.returncode == 0, result.stderr
            return json.loads(result.stdout)

        def check_denied(parameter, value):
            aws("ssm", "put-parameter", "--name", parameter, "--type", "String",
                "--value", value, "--overwrite", env=part, failure=True)

        other = "/tc-keep-it-cold-defense-other-team/station/setpoint"
        aws("ssm", "put-parameter", "--name", other, "--type", "String", "--value", "70")
        check_denied(other, "4")
        check_denied(f"/{prefix}/station/observation", "{}")
        initial = player("inspect")
        assert initial["station"]["controls"]["setpoint"] == "70"
        assert initial["station"]["observation"]["status"] == "waiting-for-organizer"
        os.environ.clear()
        os.environ.update(host)
        match = Match()
        sim_api = Simulator(verify=True)
        assert not sample(sim_api, "/" + prefix, match)["passed"]
        player("set", "station", "setpoint", "4")
        assert not sample(sim_api, "/" + prefix, match)["passed"]
        assert player("inspect", "station")["station"]["observation"]["independentTemperatureC"] > 6
        for store_name in ("station", "harbor"):
            player("set", store_name, "control", "local")
            player("set", store_name, "alarm", "enabled")
        assert player("reserve", "station")["requestedReserve"] == "station"
        for _ in range(26):
            result = sample(sim_api, "/" + prefix, match)
        assert result["passed"] and result["score"] > 0
        assert aws("ssm", "get-parameter", "--name", other)["Parameter"]["Value"] == "70"
        assert player("inspect")["station"]["observation"]["stable"]
        aws("cloudformation", "delete-stack", "--stack-name", stack)
        aws("ssm", "delete-parameter", "--name", other)
        print(json.dumps(result), flush=True)
    finally:
        proc.terminate()
        try:
            out, err = proc.communicate(timeout=8)
        except subprocess.TimeoutExpired:
            proc.kill()
            out, err = proc.communicate(timeout=3)
        assert not token.exists() or token.read_bytes().strip() not in out + err

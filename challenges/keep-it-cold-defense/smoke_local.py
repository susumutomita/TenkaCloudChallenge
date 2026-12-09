"""Opt-in smoke test: create and discard an explicitly isolated local Simulator.

Pass the filesystem path to a verified native TenkaCloudSimulator executable.
No user AWS environment, proxy, credentials file, or external endpoint is used.
"""

import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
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
        envvars = {"FRIDGE_SIMULATOR_URL": endpoint, "FRIDGE_REGION": region, "FRIDGE_FUNCTION": outputs["FunctionName"],
                   "FRIDGE_PARAMETER": outputs["RequestedSetpointParameter"],
                   "FRIDGE_MODE_PARAMETER": outputs["OperationsModeParameter"]}
        verify_env = {**admin, **envvars, "FRIDGE_CONTROLLER_ROLE_ARN": outputs["ControllerRoleArn"]}
        player = root / "player"
        (player / "app").mkdir(parents=True)
        for filename in ("app/index.py", "fridge.py", "deploy.sh"):
            shutil.copy2(pack / filename, player / filename)
        assert not (player / "organizer").exists()
        part_creds = aws("sts", "assume-role", "--role-arn", role, "--role-session-name", "cold-player", "--external-id", ext, "--duration-seconds", "900")["Credentials"]
        part = {**base, **envvars, "AWS_ACCESS_KEY_ID": part_creds["AccessKeyId"], "AWS_SECRET_ACCESS_KEY": part_creds["SecretAccessKey"],
                "AWS_SESSION_TOKEN": part_creds["SessionToken"]}
        assert aws("sts","get-caller-identity",env=part)["Account"] == "000000000000"
        def fridge(action, expected=0, env=part):
            if action == "deploy":
                path = ["/bin/bash", str(player / "deploy.sh")]
            elif action == "verify":
                path = [sys.executable, str(pack / "organizer/verify.py")]
            else:
                path = [sys.executable, str(player / "fridge.py"), action]
            result = subprocess.run(path, env=env, cwd=root, capture_output=True, text=True, timeout=180)
            assert result.returncode == expected, f"{action}: {result.stderr} {result.stdout}"
            assert result.stdout, f"{action}: empty output: {result.stderr}"
            return json.loads(result.stdout)
        assert fridge("read")["status"] == "incident-hold"
        assert not fridge("verify", 1, env=verify_env)["passed"]
        aws("lambda", "list-functions", env=part, failure=True)
        other = "/tc-keep-it-cold-defense-other-team/setpoint"
        aws("ssm", "put-parameter", "--name", other, "--type", "String", "--value", "70")
        aws("ssm", "put-parameter", "--name", other, "--type", "String",
            "--value", "4", "--overwrite", env=part, failure=True)
        assert aws("ssm", "get-parameter", "--name", other)["Parameter"]["Value"] == "70"
        print("initial hold; failed recovery; cross-team write and list denied", flush=True)
        untouched = fridge("deploy")
        assert untouched["deployed"]
        assert fridge("cool")["setpointC"] == 4
        assert fridge("read")["status"] == "measurement-not-forwarded"
        assert fridge("close-maintenance")["operationsMode"] == "kitchen-service"
        assert not fridge("verify", 1, env=verify_env)["passed"]
        print("untouched code can deploy but cannot pass, even with both cloud settings corrected", flush=True)

        aws("ssm", "put-parameter", "--name", outputs["OperationsModeParameter"], "--type", "String",
            "--value", "maintenance", "--overwrite")
        source = player / "app/index.py"
        starting_source = source.read_text(encoding="utf-8")
        assert starting_source.count("    forwarded_c = None\n") == 1
        source.write_text(starting_source.replace("    forwarded_c = None\n", "    forwarded_c = sample_c\n"),
                          encoding="utf-8")
        repaired = fridge("deploy")
        assert repaired["deployed"] and repaired["codeSha256"] != untouched["codeSha256"]
        assert fridge("read")["simulatedSampleC"] == 4
        report = fridge("verify", 1, env=verify_env)
        assert not report["checks"]["maintenanceClosed"]
        assert report["checks"]["repairedApplication"] and report["checks"]["freshKitchenReading"]
        print("real CLI Lambda update from the player edit; ordinary reads work but maintenance blocks verification", flush=True)
        assert fridge("mode")["operationsMode"] == "maintenance"
        assert fridge("close-maintenance")["operationsMode"] == "kitchen-service"
        report = fridge("verify", env=verify_env)
        assert report["passed"] and all(report["checks"].values())
        print(json.dumps(report), flush=True)
        aws("cloudformation", "delete-stack", "--stack-name", stack)
        aws("ssm", "delete-parameter", "--name", other)
    finally:
        proc.terminate()
        try:
            out, err = proc.communicate(timeout=8)
        except subprocess.TimeoutExpired:
            proc.kill()
            out, err = proc.communicate(timeout=3)
        assert not token.exists() or token.read_bytes().strip() not in out + err

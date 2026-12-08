# Keep It Cold: Cloud Recovery

Continue the browser story as the on-call operator of a fictional sushi shop. The
training fridge has a 70°C setpoint, and no fresh temperature reaches the
kitchen. Read the incident records, recover the approved revision, and restore
normal readings before bringing the kitchen back into service.

## First move

From the supplied exercise directory in Linux, run `ls` to find `logs/`,
`release/` and `deploy.sh`, then `cat logs/handover.txt`. Once the operator has
provided a temporary Simulator session, run `python3 fridge.py read`.

Set `FRIDGE_SIMULATOR_URL` to the isolated numeric-loopback HTTP URL with a
port, `FRIDGE_FUNCTION` to `FunctionName`, `FRIDGE_PARAMETER` to
`RequestedSetpointParameter` and `FRIDGE_MODE_PARAMETER` to
`OperationsModeParameter` from the deployment outputs. Set `FRIDGE_REGION` to the
signing Region (default: `ap-northeast-1`). The exercise expects AWS CLI v2
and Python 3.10 or later. Use only local Simulator session credentials.

## Organizer notes and evidence

1. The provided `./deploy.sh` packages and uploads the approved release using the
   current revision ID. Run `python3 fridge.py cool` to restore the setpoint and
   `python3 fridge.py read` to see a new reading.
2. The fridge can report its temperature again, but the kitchen is still in
   maintenance. Use `python3 fridge.py mode` to read the cloud setting and
   `python3 fridge.py close-maintenance` to return to kitchen service.
   Run `python3 fridge.py read` again to confirm kitchen readiness.

Run `python3 fridge.py verify` on a trusted copy of the catalog, with an authorized
Simulator verifier session. The command reports machine-readable pass
or fail and a corresponding exit status. It independently reads the approved
ZIP's hash and current revision before and after invocation, reads back the operation mode and checks that the Lambda reflects it, verifies normal operation and verifies that unsupported
operations are rejected. It checks freshness and the 4°C reading so changing
the requested setpoint alone does not pass. The result is not yet connected
to TenkaCloud's automated scoring.

## Isolation, resources, and teardown

The logs are fabricated and contain no exploit, request payload, or credential.
Unlike the browser story, round two uses a private SSM operations-mode setting.
It does not recreate an exposed S3 bucket or leaked key.
No public endpoints, network-capable workload, or real refrigerator are used.
The role for the controller reads only this exercise's two parameters; the participant can
only operate this exercise's function and parameters.
Never run this pack on real AWS. Use a disposable Simulator process and
terminate sessions, then remove the stack and discard that process state via
the host's supported cleanup. The exercise targets 10–15 minutes in one
Simulator Region. It allocates one Lambda, two SSM Standard parameters and
two IAM roles locally; there are no AWS charges for the local runtime.

The browser Linux entry, assignment of the files and loopback route to the
team's Simulator, and host score submission still need integration. Existing
VM-backed Battle terminal support does not prove this draft is playable in the
participant portal. Port 1 in draft metadata is a placeholder required by the
current cloud problem schema; no service listens there. Do not list or launch
this draft through the Portal until it can declare a portless runtime.

## Local verification

```sh
python3 -m unittest discover -s challenges/keep-it-cold-defense -p 'test_*.py'
make install
make agent-gate
python3 challenges/keep-it-cold-defense/smoke_local.py /path/to/verified/tenkacloud-simulator
```

The final command starts a disposable process on numeric loopback, verifies
initial failure, partial failure and full recovery with AWS CLI v2, then tears it
down. This does not verify a Linux terminal in the browser.

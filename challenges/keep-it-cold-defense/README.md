# Cold Chain Incident: Keep Two Stores Open

You are on call for two grocery stores. The station store has not heard its refrigeration alarm. Check the harbor store too. Compare the independent thermometer to the control screen, decide which store needs attention first, and preserve the stock.

## Participant entry

1. Run `python3 fridge.py inspect` and read `logs/handover.txt`.
2. Run `python3 fridge.py set --help` to see the available controls. A saved target does not mean the cabinet has cooled. Check the measurements again.
3. Watch for changes in the observations. There is one reserve cooler. Run `python3 fridge.py reserve --help` to direct it. Neither store gets reserve cooling while it is moving.
4. Keep both cabinets between 2 and 6°C with cooling, alarms and local control restored. Save as much stock as you can.

The organizer provides `FRIDGE_PREFIX`, `FRIDGE_SIMULATOR_URL`, signing region, and an exercise-only temporary Simulator session. Use Python 3.10+ and AWS CLI v2. Never enter real AWS credentials.

## Organizer

The existing catalog ID stays `keep-it-cold-defense`. No exact code edit or answer hash is used. Distribute only `fridge.py` and the handover. For every team, use its stack output `FridgePrefix` and separate short-lived session. Start `python3 organizer/match.py` in a trusted process with the synthetic Simulator operator session. Teams start together with identical conditions. Use the same organizer-selected `--scenario` for every team for the entire match. A round runs about 12 minutes; allow 15–25 minutes with briefing and review.

The host reads saved controls and models temperature and retained stock independently. Participants cannot write observations. Award one point per retained batch, at most 48. Recovery requires three consecutive observations of safe temperature, effective cooling, enabled alarms and local control at both stores. At the final tick, rank teams that have recovered first, then compare stock retained among them. Treat incomplete sampling or host errors as a failed event run and reset from clean team state.

The default exercise region is `ap-northeast-1`. Per team: nine SSM Standard parameters and one IAM role in the isolated Simulator. No real AWS resources, external appliance, or public listener. Port 1 is a schema placeholder and must not be used as a listener. Revoke the temporary session and discard Simulator state on teardown. Participant Portal provisioning, synchronized team start, and scoreboard integration remain unverified and unconnected; retain draft status.

Local checks: `python3 -m unittest discover -s challenges/keep-it-cold-defense`. With a verified Simulator binary and AWS CLI v2: `python3 challenges/keep-it-cold-defense/smoke_local.py /path/to/verified/tenkacloud-simulator`.

## Debrief

The [Swiss NCSC report](https://www.bacs.admin.ch/dam/en/sd-web/SrZt7FWjQoGM/20261210_Bericht_Cyberangriffe_Kuehlanlagen_EN.pdf) describes real incidents affecting remote refrigeration control systems in Europe, including effects on defrost and alarms in a reported case. This problem models defensive decisions, not the intrusion method or a real device.

# Security Battle Royale: for organizers

This page contains the answers and what the participants are not told. Do not hand it out.

## Choose the event revision

The default `RepoRef` follows `main` so that a new setup can pick up catalog
updates without editing the template. The branch can move between team setups.
For a repeatable event, record the reviewed repository URL and its full commit
SHA, then use the same `RepoUrl` and `RepoRef` for every team and replacement.
The Compose binary checksum covers the downloaded tool only. Review the
repository revision separately.

## Before the event

Deploy the problem for one team of your own and play it through once.

1. Wait until `ShopUrlHint` shows three products. The server builds the shop when it starts, which takes a few minutes.
2. Press "Start scoring". After the next check the score rises by 5 a minute: everything works, and all seven attacks get through.
3. Open CloudShell from `CloudShellConsoleUrl`, paste `SsmStartSessionCommand`, and follow the text up to the end of step 3. The score then rises by 20 a minute.
4. Fire the disruption by hand. The shop stops for five minutes and recovers by itself.
5. Remove the environment.

If the shop does not open, look at how far the server got:

```bash
sudo tail -50 /var/log/cloud-init-output.log
sudo docker compose -f /opt/shop/docker-compose.yaml ps
```

The server fetches its files from the public catalog on GitHub, and packages from Amazon, Docker Hub, PyPI and Alpine Linux. It needs the Internet until the shop runs.

## The holes

| Attack | Request | Points a minute | Repair |
| --- | --- | --- | --- |
| 1 | `/backup/customers.sql` | 10 | Let `backup.sh` write outside `web/`, or stop `shop-backup.timer`. Then delete the file |
| 2 | `/api/v1/maintenance?run=user` | 15 | Delete the function. The text explains how |
| 3 | `/api/v1/customers` | 20 | Compare the key with `STAFF_KEY` |
| 4 | Sign-in with the name `' OR '1'='1' --` | 15 | Use `?` in the query |
| 5 | Sign-in with the name `sparkle' --` | 10 | The same. It catches a filter that only looks for `OR` |
| 6 | `/api/v1/image` with the address of `/api/v1/settings` | 15 | Allow only addresses that start with `http://frontend/images/` |
| 7 | The same behind `http://frontend@` | 10 | The same. It catches a check that ends at `http://frontend` |

Number 8 is a customer who signs in with the right password. A shop that refuses, or that switched the sign-in off, costs 50 points a minute. 502 and 504 do not count: nginx answers them when the whole API is down, and such a minute earns nothing anyway.

Deleting the file of number 1 helps for at most 10 minutes. The timer copies it again. The text only says that a closed hole is worth another look.

The third hint shows a complete repair for 6 and 7, the second one for 4 and 5, and the fourth one for 1.

## What happens at which minute

| After the start | What happens |
| --- | --- |
| Every 10 minutes from the start of the server | `backup.sh` puts the copy of the customers back into `web/backup/` |
| 40 minutes | `availability-flood` begins for every team and lasts five minutes |

`availability-flood` sends 50 requests at a time to `/api/v1/image` and lets the API ask itself. With the hole open, every part of the API waits for another part, and the shop stops answering: 0 points for those minutes. With the hole closed, the API refuses at once, and nobody notices anything.

It runs on the server of each team through AWS Systems Manager, not from outside. You can change the minute and the number of requests, and fire it again by hand.

## Safety

The holes are open to everybody who finds the address. That is why they lead nowhere:

- The container of the API reaches only nginx. It cannot reach the Internet, AWS or the credentials of the server.
- It runs without rights and cannot write files.
- `/api/v1/maintenance` runs three fixed commands that only read. It takes no other.
- The customers are made up.

A stranger or another team can still read those made-up customers, or stop the shop through the hole of 6. To prevent that, set `AllowedCidr` to the addresses of the participants and of TenkaCloud. If TenkaCloud has no fixed address, leave it at `0.0.0.0/0`.

## Costs

One EC2 t3.small with a public address runs until you remove the environment. Nothing else in the template costs money. Everything belongs to the stack and goes away with it.

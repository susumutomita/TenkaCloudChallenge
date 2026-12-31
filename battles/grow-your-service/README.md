# Grow Your Service!

You run a growing photo album, news site or ticket shop. Start with 100 regulars, 500 coins, a small server and a small database. Spending early can bankrupt you. Waiting too long turns customers away.

[Choose a service](docs/choose.png) · [Build](docs/build.png) · [Overload](docs/full.png) · [Year in review](docs/year.png)

## Play

Open the Battle in the participant portal and pick a card. Compare this month’s forecast and next month’s event with the load on the two components. Preview at most one upgrade, stop unwanted parts for free, then advance. The report shows how many customers got through and where the money went. The year ends after twelve months, bankruptcy or quitting. Start another year or replay a completed month in unscored practice. Allow 5–8 minutes per year.

Each solvent month is worth its closing coins plus three times next month’s regulars. The scoreboard takes the highest such value across all scored years, divided by 100 and rounded down. Quitting and bankruptcy preserve that record.

## Hosting and cost

Select this draft Battle as the only rules-only Battle in a local event. The coordination plugin owns the year, validation and scores. The StatusPanel only receives its team’s view and uses the shared rules for previews. Coins are fictional. No AWS resources, Region, Docker, paid services or participant setup are needed. End the local event and stop the host normally. There are no exercise resources to tear down.

## Verification

From the catalog root with Bun 1.4.4 and Node installed, run

```sh
make install
(cd battles/grow-your-service/game && bun install --frozen-lockfile --ignore-scripts && bun test && bun run typecheck)
make build
make agent-gate
tenkacloud start --catalog "$PWD"
```

On TenkaCloud v3.2.0 the directory argument imports the catalog, but creating an event with a plugin requires an explicit trust decision. For a reviewed local checkout, stop the first host and put the following in a separate `catalog-sources.json` outside the repository, replacing the absolute path. Start with `tenkacloud start --catalog /path/to/catalog-sources.json --no-simulator`. This permits code from that catalog to run.

```json
{"schemaVersion":1,"sources":[{"path":"/path/to/TenkaCloudChallenge","code":true}]}
```

Use a one-team event. In Japanese and English at desktop width and 390 × 844, play through the annual chart. Check the overload report and try a practice replay. The game tests cover the worked years, forecast visibility, 200 generated years, three strategies over 60 years per service, operation validation, scoring and serialized state size.

# List customization fixture

Run `PYTHONPATH=. python3 test/host_browser.py` from the challenge directory with Chromium and Python Playwright. No HTTP server or tenant is required. Playwright fulfills only the two exact loopback page URLs in memory and blocks any other page request. There is no installation or upload step.

| Host display language | 1280 px | 390 px |
| --- | --- | --- |
| Japanese | [Desktop](../evidence/host-ja-1280.png) | [Mobile](../evidence/host-ja-390.png) |
| English | [Desktop](../evidence/host-en-1280.png) | [Mobile](../evidence/host-en-390.png) |

The browser locale is deliberately opposite to the fake login language. The list script listens to `app.record.index.show` and `mobile.app.record.index.show`. It uses the corresponding app API to verify the app ID and append a single shadow root in the header space. Event records are never read. The test makes that property throw if read and checks that the original table and sibling node survive. Repeated registration, remount, refresh and late responses never create another panel. Each check clears the previous result. A five-second timeout offers a retry. This timeout is a local display policy and gives no evidence about live latency.

The adapter only runs at the fixed synthetic origin in the test. `entry.script()` assembles the classic script in memory using the same story cards, table, instructions and styles as the standalone exercise. The settings button uses same-origin navigation to the fixture's app settings route. It cannot accept a destination. The route shows a placeholder, with no settings editor. The test runner changes the published observation and returns to the list. The real settings route, mobile availability, host styling and actual publication remain unverified.

`Reader` binds one synthetic identity to a zero-argument observation source. It validates the team, app, viewer, generation, revision, original roster and visibility facts, then calls the shared pure judge. The scoped verdict and visible reception fields cross the bridge. The success-only response can also include the team code. Unknown, mismatched and malformed observations have no verdict. UI identity checks guard against stale display only. A real integration still needs authenticated server-side identity binding, a trusted published-state reader for both roles, a fixed read-only transport and live verification of the host APIs. No proxy, credentials, native permission changes, reset, scoring or code delivery are wired into this panel. The standalone exercise remains available separately. Neither the disabled templates nor the catalog include the host fixture.

## Role evidence and synthetic success gate

[RoleJudge](roles.py) has three injected zero-argument reads. One resolves the active publication, one represents the setup administrator's complete original roster and one returns only visible reception fields and observed capabilities. The synthetic operator calling the judge has a separate identity. The adapter checks the caller before reading. It requires matching team, app, viewer, generation and published revision, including a second current-publication read after evaluation. The revision floor is in memory for the lifetime of one instance. The fake reports completeness explicitly. Absent fields use null and inaccessible rows are omitted. A transport error or incomplete page cannot establish that a row is hidden.

The adapter joins by the original record IDs, checks the full original names, classifications and phone values, then uses Reader and the existing pure judge. The internal response includes a per-instance synthetic phrase only if all four outcomes pass. The legacy panel projection still removes that field. The paired host now uses the scoped judge adapter and displays the same code as the team exercise after success. Refresh clears the previous result. The browser never submits a score directly. No credential or role change is involved. Run `python3 -m unittest test.test_role_judge` for all 16 outcomes, draft-only saves, failed or mixed reads, caller separation, overrestriction, replacement generations, revision changes and concurrent reads.

The mock caller is supplied by the harness. The browser cannot choose a role or destination. A production service still requires authenticated caller-to-team mapping, authoritative deployment and record identities across restarts, independent complete role reads with reliable capability and publication evidence, and a scoped read-only Lambda endpoint. Neither the fake nor a browser identity check proves any of those properties.

## Terraform test boundary

The [paired loopback test](../test/terraform/README.md#desktop-customization-readback) verifies this exact desktop bundle before upload and again after reading it through the TLS fake. Chromium runs the retrieved file at creation and after reset. The standalone host test uses the same reviewed digest and still generates the four screenshots. The pinned provider's desktop configuration cannot distribute mobile JavaScript. The mock host and reader remain necessary for both test modes.

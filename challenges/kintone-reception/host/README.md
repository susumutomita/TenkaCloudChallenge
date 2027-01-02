# List customization fixture

Run `PYTHONPATH=. python3 test/host_browser.py` from the challenge directory with Chromium and Python Playwright. No HTTP server or tenant is required. Playwright fulfills only the two exact loopback page URLs in memory and blocks any other page request. There is no installation or upload step.

| Host display language | 1280 px | 390 px |
| --- | --- | --- |
| Japanese | [Desktop](../evidence/host-ja-1280.png) | [Mobile](../evidence/host-ja-390.png) |
| English | [Desktop](../evidence/host-en-1280.png) | [Mobile](../evidence/host-en-390.png) |

The browser locale is deliberately opposite to the fake login language. The list script listens to `app.record.index.show` and `mobile.app.record.index.show`. It uses the corresponding app API to verify the app ID and append a single shadow root in the header space. Event records are never read. The test makes that property throw if read and checks that the original table and sibling node survive. Repeated registration, remount, refresh and late responses never create another panel. Each check clears the previous result. A five-second timeout offers a retry. This timeout is a local display policy and gives no evidence about live latency.

The adapter only runs at the fixed synthetic origin in the test. `entry.script()` assembles the classic script in memory using the same story cards, table, instructions and styles as the standalone exercise. The settings button uses same-origin navigation to the fixture's app settings route. It cannot accept a destination. The route shows a placeholder, with no settings editor. The test runner changes the published observation and returns to the list. The real settings route, mobile availability, host styling and actual publication remain unverified.

`Reader` binds one synthetic identity to a zero-argument observation source. It validates the team, app, viewer, generation, revision, original roster and visibility facts, then calls the shared pure judge. Only the scoped verdict and visible reception fields cross the bridge. Unknown, mismatched and malformed observations have no verdict. UI identity checks guard against stale display only. A real integration still needs authenticated server-side identity binding, a trusted published-state reader for both roles, a fixed read-only transport and live verification of the host APIs. No proxy, credentials, native permission changes, reset, scoring or code delivery are wired into this panel. The standalone exercise remains available separately. Neither the disabled templates nor the catalog include the host fixture.

## Terraform test boundary

The [paired loopback test](../test/terraform/README.md#desktop-customization-readback) verifies this exact desktop bundle before upload and again after reading it through the TLS fake. Chromium runs the retrieved file at creation and after reset. The standalone host test uses the same reviewed digest and still generates the four screenshots. The pinned provider's desktop configuration cannot distribute mobile JavaScript. The mock host and reader remain necessary for both test modes.

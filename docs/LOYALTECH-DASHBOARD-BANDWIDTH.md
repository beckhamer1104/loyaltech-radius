# Dashboard bandwidth TX/RX

The dashboard reads the selected persistent interface directly from the registered active MikroTik NAS, using its existing API connection settings. Both dashboard.view and routers.view permissions are required. The browser receives only router IDs/names, interface metadata and rates, not credentials. RouterOS commands are read-only: interface print and interface monitor-traffic once.

RX means received by the selected interface; TX means transmitted. On the WAN these typically correspond to download/upload respectively; on LAN the direction is reversed. Select one WAN interface rather than summing overlapping interfaces. The chart shows Mbps (decimal), sample averages and peaks for 5/15/30 minutes, and actual sample timestamps. It collects history in memory while the dashboard is open. Refreshing or switching the selected interface clears that history. Missing samples are not reported as zero; gaps break the line.

The browser polls every five seconds while visible. Per backend process, samples are cached for five seconds, interface lists for one minute, concurrent reads deduplicated, one request per router at a time and at most two router reads simultaneously. Failed reads are temporarily cached; connection and read have hard deadlines. API-SSL requires a trusted certificate. Neither database schema nor router configuration is changed. Existing RADIUS traffic endpoints are untouched. Local and remote frontend builds use the existing API client.

CI covers parsing, malformed responses, duplicate requests, concurrency, failed-connection cooldown, chart history and MKS voucher rendering. Live verification on the registered RouterOS 6/7 router still needs a separately approved deployment; do not automatically deploy to CT204.

# System tools & logs

The **Tools** tab, `/?tab=tools`, provides a live system log inspection terminal for power users and developers to inspect system activity, service telemetry, and hardware diagnostics directly from the browser without requiring SSH.

Under its title, the tab says whether these logs are also sent to a log server on the network; [Log forwarding](../syslog.md) explains how to set that up.

### Log sources

* **System (`/var/log/messages`)**: webOS system daemon logs written by PmLogDaemon, tracking system services (e.g. `sam`, `audiooutputd`, `pqcontroller`, `fancontroller`).
* **Debloat-TV (`/var/lib/tvweb/tvweb.log`)**: Output from the Debloat-TV server, stamped with the TV's uptime so it interleaves with the other sources, and tagged `[INFO]`, `[WARN]`, `[ERR]` or `[DBG]`. When the file has just been trimmed, the lines kept from before are shown with it. The file outlives a restart of the TV, and lines from an earlier boot come before this boot's. A crash is written as `fatal:` lines with the error, its stack and the memory in use.
* **Kernel (`dmesg`)**: Linux kernel ring buffer, covering device drivers, thermal alerts, USB events, and network interfaces.

### Inspection features

* **Multi-source interleaving**: Merges lines from selected sources into a single unified timeline based on monotonic seconds since boot.
* **Filtering & search**: Instant search with match highlighting, plus level filters (All, Errors, Warnings, Info), with the number of errors and warnings shown on their filters.
* **Live view & pause**: The view follows new lines as they are written, fetching only what is new, and stops while the browser tab is hidden. It opens at the newest line; scrolling up holds it in place, and **Jump to latest** follows again.
* **Inspector drawer**: Clicking any log line expands detailed metadata and renders pretty-printed, syntax-highlighted JSON for structured webOS event payloads.
* **Export & copy**: The lines shown, after any filter, copied to the clipboard or saved as a timestamped `.txt` file for a bug report. On a TV with Stay connected (webOS 7 and later), the export also ends with LG's power timeout log when the TV has one. It names the service that did not answer the last time the TV tried to sleep and restarted instead, and it survives that restart, which clears the other logs.
* **Hide private details**: On by default, it takes passwords, tokens, serial numbers, postcodes and locations, Wi-Fi network names, and MAC and IP addresses out of what is copied or exported. The view itself always shows the full log. The logs can still name the apps in use, so it is worth reading them before posting.

### Debug logging

Choose **30 min** or **120 min** and switch **Debug logging** on before
reproducing a problem. The time left appears beside the switch. Switch it
off early or let it expire. Restarting Debloat-TV ends the session.

Temporary logging adds remote key timings and up to two TV service log
lines per second. These go to the normal Debloat-TV log, including any
[log forwarding](../syslog.md) set up for it. Older entries can roll out
of the log during a long session.

**Download diagnostics** saves the latest 1,000 Debloat-TV entries, or
as many as are available, regardless of the filters on screen. It always
hides private details using the same rules as Export. It also requests
the current [CPU and memory lists](metrics.md#performance), including
app names or IDs and process numbers. Sampling takes about five seconds.
If a list is unavailable, the download still includes the log.
Download while the problem is happening and check the file before sharing it.

### Log levels

If debug logging is already enabled in the server settings, the switch stays on and the timer is unavailable. The persistent level is set in `/var/lib/tvweb/config.json`:

```json
"logging": { "level": "info" }
```

`info`, the default, writes the server's normal activity. `quiet` leaves that out and writes only warnings and errors. `debug` adds extra detail for troubleshooting: each call to the TV's services as it starts and ends, flushed to disk at once so the last lines survive a TV that restarts itself, and the timing of each remote key. The level is read when the server starts, so a change takes effect after `/var/lib/tvweb/tvwebctl restart` or a reboot of the TV.

![Tools tab: source, level and line filters, search, Live switch, and the log](../screenshots/tools.png)

*Live webOS system logs, Debloat-TV daemon events, and kernel ring buffer diagnostics.*

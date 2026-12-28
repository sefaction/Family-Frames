# Player status and controls

Open **Player** from an enabled frame. A paired page checks in about every 3.5 seconds. Status uses server receipt time. After 15 seconds without a report a player is stale and its picture is removed. The last seen time is kept in memory until restart, deletion or a settings change. Dashboard previews do not check in. Multiple fresh pages are explicitly marked and cannot be remote controlled. Each page has a temporary random ID. There is no persistent device identifier.

The reported photo requires a matching recent playback entry and fresh, authorized history thumbnail. It can be unavailable if a report was lost, a selection changed or the provider is unavailable. The panel displays the first picture of a pair.

One command at a time can target the only current page. Commands expire after 12 seconds. Pending commands are retried with the same ID until acknowledged, expired or cancelled. Received means the page accepted the action. It does not prove a person saw the next image. A restart drops in-flight commands. No command backlog is replayed after an outage.

## Schedules and pins

Edit **Timing → Sleep schedule**. Set the time zone under Photos. The start day determines the weekday or weekend window. Overnight periods extend to the following morning. Equal times skip that day's window. Repeated local hours follow the same rule on both occurrences. Quiet hours show a black page. They do not turn off hardware or the backlight, or revoke an otherwise authorized link. A timed wake is available under Player. Admin previews remain available.

Expand a photo in History and choose Pin photo. Set a duration, then confirm. Release it early from Player. A pin supersedes one-time stories and respects quiet hours. Schedule overrides and pins survive server restarts but expire on settings changes, revocation or deletion. Back up stopped data and roll back with a matching database backup.

## Outages and offline playback

A failed feed clears the photo and retries at 2, 4, 8, 16 and then 30 seconds. A network-online event requests an earlier retry. New pages must first reach the server. A separate launcher should retry page startup after a cold boot.

Persistent offline playback is **disabled**. A browser that has lost network access cannot check a link revocation. Without tested storage isolation and deletion on each supported model, the safer fallback is to retain zero pictures offline. The app never places photos in Cache Storage, local storage or IndexedDB. Media responses request no storage. Platform-managed browser memory is outside this guarantee.

Before offering an opt-in, test on disposable synthetic profiles on each supported device. Require secure per-profile storage, a short absolute lease that fails closed on clock rollback, bounded bytes and count, removal on re-pair, expiry, provider replacement or logout, and recovery under quota pressure. Exercise network loss, server restart, cold boot with Wi-Fi absent, reconnection after revocation, and deletion during an outage. A device that fails any check keeps the neutral fallback. This software test does not certify a hardware model.

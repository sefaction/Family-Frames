# Events, reminders and temporary notes

## Seasonal events

In **Look → Seasonal themes and collections**, set one inclusive event window per frame using the time zone under Photos. Winter, Autumn and Spring change only text styling and placement. Preview the look before saving, or end the event and apply to restore the ordinary look. Annual windows can span New Year. February 29 becomes February 28 in shorter years.

Choose a capture date range to show a limited trip recap or anniversary collection. Preview uses the saved photo sources. Eligible dated photos play chronologically within the current sample. Missing dates are skipped. An empty collection returns to the ordinary mix. A new provider sample can change the available sequence. A temporary pin or a one-time story takes precedence over a collection, which takes precedence over ordinary birthday and memory turns. Quiet hours blank everything. The schedule is evaluated again after a restart.

## Reminders and weather

Choose up to 20 people under **Photos → Memories and birthdays**. This explicitly opts into showing a name for the nearest upcoming birthday in the chosen window, independent of the photo name overlay. The person must appear in the eligible sample. Raw birthdays stay on the server. Empty selection disables reminders.

Weather is off by default. Enabling and saving coarse coordinates under **Look → Weather** permits the server to send those coordinates, rounded by the owner to one decimal place, to [Open-Meteo](https://open-meteo.com/). The built-in integration is for a personal installation. Review the [provider terms](https://open-meteo.com/en/terms) for other uses. Temperature and conditions are cached server-side for up to 15 minutes. Stale or failed observations are omitted. No provider key or coordinates are passed to the player.

## Notes

In **Player**, preview and confirm a plain-text note of at most 120 characters. Anyone using this display link may see it. Dismiss early or let it expire in 1 to 30 minutes. The server keeps the active message only in memory. Restart, deletion or changing the frame revision ends delivery. A player briefly offline clears the display on a failed poll. Reconnection never replays a queue.

Back up stopped data before upgrade. Use a matching database backup and image for rollback.

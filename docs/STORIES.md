# Memories and one-time stories

Open **Edit → Photos**. A minimum people count is a hard filter applied to every allowed photo, including history media. Only distinct visible people with IDs count. With a nonzero minimum, missing people data means no match.

**Memories and birthdays** uses the frame's time zone for today and the photo's local capture day. Existing profiles start in UTC. Newly created profiles use the administrator browser's zone. Set the zone explicitly for a distant frame. February 29 anniversaries fall on February 28 in non-leap years.

- On this day gives an earlier year's matching photo a turn every five plays.
- Birthday spotlight gives the chosen person priority every other turn on their birthday. It wins over On this day. Dismiss for today through Photo stories. Neither mode changes the source rules.
- When no event matches, normal playback continues. Event selection is recalculated from dates whenever a feed is requested, including after a restart.

**Photo stories** previews the current authorized sample. Save source changes first. Growing up picks one photo per available year, up to twelve. Same age finds two different photos closest in completed months within the chosen range. Then and now picks two photos at least a year apart, favoring unused photos. Pin the pair for a single pass or play a sequence once. Only visible, matched people are considered. Names and age labels follow the separate opt-ins under Look.

A story plays sequentially on each display using a profile. Stop it early in Photo stories. Linked players share position. Playback reports advance the sequence. A revision change, expiry or lost eligibility returns the frame to the usual mix. A short outage cannot reserve a playlist indefinitely. Stories store only bounded references, a revision and an expiry. Back up stopped app data before upgrading. Restore the pre-upgrade database together with the prior image for rollback. Earlier builds may reject newer settings. The optional age overlay requires the separate age feature in #46.

Results are limited to available metadata in a restricted sample. The client never receives a raw birthday from this feature. Motion, sleep and offline behavior require separate device checks.

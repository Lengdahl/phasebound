# Phasebound v0.6.1 — Local practice and security notes

Admin is a public practice menu in this single-player build. It has no password, new endpoint, account, persistent entitlement or system privilege. The picker accepts only valid integer stage indexes and only offers direct arenas for boss stages. Practice uses temporary run state. Death and completion handlers skip campaign updates, and persistence also refuses writes during practice. Leaving via Chapters restores normal progression rules. Opening the picker pauses a run. Selecting a target discards the active run, including unbanked items.

Anyone who receives the game can practice every encounter. Consider spoilers before sharing. Local saves are editable and are unsuitable for trusted competition or rewards.

## Earlier hardening review

The following findings and mitigations come from the v0.4.5 review of v0.4.4. They describe the original scope and are not an independent security audit of the new release.

## Findings and changes

| Priority | Finding | Mitigation | Residual risk |
|---|---|---|---|
| High | Local save schema accepted arbitrary fields, types and lengths; malformed data could crash menus or flow into HTML templates | 64 KiB input cap; known field projection; stage, shard, count and weapon validation; recompute progression, achievements and equipped skin | Local player or same-origin scripts can still forge plausible saves; no anti-cheat guarantee |
| High | No CSP to restrict injected script or network requests | SHA-256-pinned JS/CSS; block external scripts, connections, frames, objects, forms, inline event handlers; no external runtime dependencies | A compromised original download or origin can replace both app and CSP; local file does not enforce frame-ancestors or permission headers |
| High | Generic cache lookup accepted entries from other origin caches; broad cleanup and navigation fallback | Exact URL allowlist, scope-specific cache, verify SHA-256 of installed/cached bytes, refuse mismatched responses, no arbitrary fallback | A compromised worker or trusted origin can rewrite hashes; cache availability depends on browser; old cache remains until browser cleans it |
| Medium | General purpose local server exposed any files in directory, followed symlinks, and opened browser before checking bind success | Loopback-only bounded server, explicit static allowlist, no listings, reject private paths and symbolic links, host validation and cross-site request rejection, read-only methods, bind before launch | Not a production server; local processes remain trusted; use dedicated origin |
| Medium | Browser framing and powerful features were not explicitly restricted | HTTP headers deny framing, disable camera/microphone/location/payment and selected device features; no CORS, nosniff, no referrer | HTTP headers require correct hosting, cannot all be set in file mode |
| Low | Resource growth and display scaling | Bound particle count and render canvas dimensions, release finished audio nodes, restrict invalid menu IDs | No exhaustive long-running performance or denial-of-service benchmark |
| Low | Motion effects | Follow reduced-motion preference for shake and player invulnerability blinking; sound remains opt-in | No formal accessibility or photosensitivity review |

## Trust boundaries
The browser sandbox, user device and operating system; application origin and HTTPS host; local launcher and HTTP endpoint; origin storage and caches; user inputs and downloaded package. No backend, accounts, credentials, purchases, remote scoreboards or user-generated shared content are currently present. Local progression is not authoritative. If multiplayer, money, account or leaderboard features are added, perform a new threat model and enforce validation/authorization on a trusted server.

## Testing

See test-results.txt for the tests run on this release. The HTML policies and worker asset hashes were regenerated for both editions. The same cache prefix allows the service worker to clean up older versions in its own scope. Clear site storage only if you are willing to lose local saves. No physical device testing or independent security certification was performed.

The stored shot bonus and the crash sequence exist only during the fight. The campaign uses the same storage key. Control preferences use a separate browser storage key, phasebound_controls_v1. Inputs are capped at 512 characters and validated as booleans or bounded integer choices. Optional vibration is off by default. The game does not log touch coordinates or transmit settings. No network endpoints or remote assets were added.

## Merchant and local progression

Each purchase stores the amount paid. Existing v0.4.9 ownership flags without a payment record use the previous prices. Only the original or current price for each item is accepted. Available credits equal validated distinct shards in cleared stages minus these payments. The loader checks strict booleans, affordability and discovery before granting upgrades. Failed purchase writes roll back the in-memory change. Practice has no purchase rights. Local data can be edited by a device owner. This is a single-player currency with no real-money or network functionality. Keep one active game tab per save to avoid competing writes.


## Movement gear

Boss practice begins inside an arena and cannot save results. The movement choice is one allowlisted value. A new slot requires a 30 CR receipt, discovery and sufficient banked shards. Legacy saves with the first boss clear can retain their previously earned movement slot at zero cost. Swaps retain the original receipt. An unsuccessful save restores the previous loadout and balance. These checks protect ordinary single-player progression. A local player can still modify their own game or progress.

## Navigation and progression

The Shop shortcut checks for a campaign discovery and excludes practice. Purchases use only saved shard records. Shop visits preserve the current run in memory. The results panel can be redrawn independently of awarding credits and kills. A midair equipment change preserves a spent aerial action until landing. The Main Menu warning protects against accidentally abandoning pickups during a campaign stage.

## Chapter difficulties

Hard availability comes from validated Normal boss records. Hard records are bounded to 15 stages and must form a continuous sequence within each eligible chapter. Unknown difficulty selections are rejected at stage entry. Relative stage times must be finite and in range. The game derives veteran achievements from completed Hard chapters. The existing per-stage shard sets prevent extra payments on the same shard across difficulties. Practice uses its own difficulty setting and cannot bank rewards.

The menu art uses local drawing commands. The packaged game has no new network dependencies. The regular security caveat about a device owner being able to modify their own local save still applies.

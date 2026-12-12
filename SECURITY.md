# Phasebound v0.4.5 — Security review

Scope: v0.4.4 standalone HTML, game logic, localStorage, PWA service worker/manifest, and Windows local launcher. This is a targeted source review and automated regression suite, not a penetration-test certification.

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
See test-results.txt and worker-test-results.txt. Tests exercise actual local HTTP requests, Chromium HTML rendering and game functions, synthetic save data (1,000 randomized inputs), CSP policy violations, and mobile emulation. Service-worker install and caching logic is exercised with mocked worker APIs in Node, not actual browser installation. Browser navigation to local/file URLs was blocked by the test environment, so direct navigation, actual PWA offline reload, real Android/iOS, Windows launcher, Safari/Firefox, full manual campaign, production hosting headers, and third-party security review remain unverified. No remote exploit or arbitrary execution on the player's device was demonstrated. Keep browser/OS updated, verify release checksums from a trusted source, and use a dedicated HTTPS host. A checksum distributed with the ZIP is not a signature.

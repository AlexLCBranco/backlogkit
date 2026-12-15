# Feature backlog — SelfChat

Planned work only, nothing built. Shipped items move to `BUILT.md`; ideas that are not planned live in `IDEAS.md`.
IDs are SC-1, SC-2, ... (never reused or renumbered). Status: Candidate → Approved. Only the owner approves.

## Next

- **SC-23 switch-over:** done 2026-12-07. `storage-rebuild` was merged into `main`; `main` is the only branch (v3.2.0 since SC-18 and SC-25). Open question for the owner: retire the hosted site (`selfchat-home.vercel.app`) or leave it.
- **Owner check (SC-25):** in a normal Chrome tab, press Ctrl+2 with SelfChat open. Chrome is expected to switch tabs instead of opening chat 2 (which is why Alt+1–9 was added and is the listed binding). This cannot be automated: test tools send keys straight to the page and skip the browser's own shortcuts.

- **SC-22a done, stopped at its gate (real free plan checked 2026-12-10).** Prototype and full results in `prototype/sc22a/README.md`; the deployment and its database were deleted. No request failed or hit the 10 ms limit. Within the 5 ms aim with these settings: log pages bounded to 256 KB (max 3 ms), attachment chunks of 256 KB one per request (max 3 ms), import/restore parts of at most 100 KB. Ordinary sends: 2 ms typical, 5 ms p99, rare 6–7 ms spikes. Owner decided 2026-12-10: per-message cap 100 KB. Owner decided 2026-12-10: attachments in D1 only, R2 not used and the R2 card check dropped; new messages show at once with a clock (see `DECISIONS.md`).

- **SC-22b done locally, stopped (2026-12-10).** Cloud server, storage and login in `cloud/` (see `cloud/README.md`), with its durability tests: 30/30 pass, throwaway data only, local Cloudflare runtime. Not deployed; the app does not use it; nothing changed for the owner. SC-22c does not start before the owner says so. SC-22c also needs: serving the app from the cloud server, `store-core.js` learning the staged operations, clock-then-tick sends with the close-tab warning, removing Empty Trash.

- **SC-22c done (2026-12-10): switched over, merged to `main`.** The cloud (`https://selfchat.alexlcb.workers.dev`) is the source of truth; final catch-up verify RESULT: MATCH (2,088 messages, 14 chats, 1 Trash item, 275/275 files, same 19 missing pictures); the PC runs the read-only copy at sign-in; `Documents\SelfChat Data` frozen at 3,786 records; GitHub second backup every 3 hours. The old Vercel site was retired the same day (owner's yes, without 4 pictures of messages deleted there on 2026-11-24). Still open: SC-22d (phone). History of the batch:** Done: stop gate passed on the real free plan (fix: staged parts at most 20 KB); read-only tokens and backup status in the cloud server; app served from the cloud behind the login (v3.3.0: cloud mode with clock-then-tick, close-tab warning, backup age warning; Empty Trash and Delete permanently removed); PC copy (`pc-copy.js`, `node server.js --copy`); staged parts in `store-core.js`/`store.js`; second backup job (`backup-repo/`); migration script, dry-run on this PC with a copy of the owner's data: MATCH (2,077 messages, 14 chats, 1 Trash item, 272/272 files; 19 messages point at pictures missing since the Nov 30 import). Deployed to `https://selfchat.alexlcb.workers.dev` and migrated 2026-12-10: RESULT: MATCH (2,085 messages, 14 chats, 1 Trash item, 274/274 files, same 19 missing pictures); PC copy and GitHub second backup (every 3 hours) synced to 3,779. Waiting: the owner sets the password, then decides the switch-over. See `CLAUDE_HANDOFF.md`.

- **SC-22d done (2026-12-10, v3.4.0): SC-22 is complete.** Offline send queue (clock, survives closing the app, background send on Android), offline reading from the device's copy, installable with PNG icons, phone layout polish, SC-26 share to SelfChat (the owner's phone is Android, so it applies; owner, 2026-12-10), SC-27 safety ticks, SC-28 opens ready to type. Built items are in `BUILT.md`. **Owner checks on the real phone** (cannot be automated: a real phone's install, keyboard and share menu): see `CLAUDE_HANDOFF.md` (SC-22d).

- **SC-21 dropped** by the owner on 2026-12-07 (see `DECISIONS.md`). The ID is not reused.

- **SC-36 done (2026-12-14, v3.4.3):** measured on a copy of the owner's data, then fixed: a chat draws only its newest 120 messages and adds older ones while scrolling up; off-screen bubbles skip layout; `messagesFor` sorts without building Dates per comparison. Numbers in `BUILT.md` and `CLAUDE_HANDOFF.md`. Not changed: the first open on a new device (~1.1 s PC / ~2.3 s phone-speed, reads and checks the whole log once); All Messages and the split view still draw every message. **Owner check:** whether it feels fast on the real phone (cannot be automated: feel).

- **SC-29 done (2026-12-14, v3.5.0):** a yellow clock until stored, then the yellow double "seen" tick; nothing else. Replaces the SC-27 one/two-tick rule (`DECISIONS.md`). Next by table order: SC-30.

- **SC-30 done (2026-12-14, v3.6.0):** divider messages number the items and pictures after them; Copy batch copies the numbered list, Save pictures downloads img 1, img 2, ...; a divider is a message (`DECISIONS.md`). Next by table order: SC-31.

- **SC-31 done (2026-12-14, v3.7.0):** a project chip on each numbered batch item (one tap on the chip, one tap on the project; the last used first); Copy batch writes "3. [Gauntlet] ...". The chip is a field on the message; the project list (Settings → Backlog projects) is kept on each device, not synced (`DECISIONS.md`). Offline the chips show and copy, but setting one needs a connection. Next by table order: SC-32.

- **SC-32 done (2026-12-14, v3.8.0):** a kind chip next to the project chip; one tap moves Build (not shown) → Idea → Question → Build; Copy batch writes "7. [Gauntlet] [question] ..." and nothing for Build. A `kind` field on the message, none for Build (`DECISIONS.md`). Offline the kinds show and copy; setting one needs a connection. Next by table order: SC-33.

- **SC-33 done (2026-12-14, v3.9.0):** "Paste receipt" on a divider reads the RECEIPT block of Claude chat's answer; each item shows what it became (BT-88, I-11, "question") and the divider says "22 sent · 22 accounted for" or which numbers have no line. A newer receipt replaces the tags. Stored as `became` on each item's first message and `receiptDay` on the divider (`DECISIONS.md`). Offline the tags show; reading a receipt needs a connection. Next by table order: SC-34.

- **SC-34 done (2026-12-14, v3.10.0):** each divider has one status row: "Open", or "Sent 14 Dec" once Copy batch was used (one click on it marks the batch open; the copy toast has Undo), then "3 new since sent" for items written after the last copy, then the SC-33 receipt count without its "N sent" (items new since the send are not listed again as not accounted for). Stored as `sentAt` on the divider (`DECISIONS.md`). Offline the state shows and Copy batch still copies, but marking needs a connection. Next by table order: SC-35.

- **SC-35 done (2026-12-14, v3.11.0):** a message, caption or edit that looks like a password or key asks "This looks like a password or key. Save it as a message?" with "Save anyway" and "Don't save" (focused; Enter and Escape are Don't save, the text stays). Checked on the device only, also offline; shared text asks when it is sent. Also: a key-like draft is no longer saved to the cloud as a draft (`DECISIONS.md`). Not covered: message titles, tags, chat notes, section names. Next by table order: SC-37.
- **SC-37 done (2026-12-14, v3.12.0):** the chat list header shows the app icon (`icon.svg`) where the green "S" circle was, 40×40, same place, sharp at every size (it is the SVG). Next by table order: SC-38.

- **SC-38 done (2026-12-14, v3.13.0):** a picture with text has a copy-text button beside the text, visible whenever the message is hovered (also over the picture) and in view whenever the text is; it copies the text only. Cause of the bug: the old copy button sits at the top of the picture and hides while the mouse is over the picture. The phone menu says "Copy text". Next by table order: SC-39 (waits for bettracker BT-105).
- **SC-39 done (2026-12-14, v3.14.0):** rambles: one chat can be the Bets chat (chat menu → Make Bets chat); a row of today's games with a bet (day ends 05:00) and the active game's bets above the typing box; what is on ties every message sent (`ramble` field on the message); tags open a game's or bet's view; `?ramble=bet:<id>` / `?ramble=game:<date>:<key>` open views. The list comes through the cloud server's `GET /api/ramble` with the `RAMBLE_KEY` secret (`DECISIONS.md`). **Owner's hand step:** put the key in the Worker (and the same key in bettracker's Vercel `RAMBLE_KEY`); until then the Bets chat says the key is not set. Next by table order: none (the Approved table is empty).

## Approved

| ID | Feature | Notes |
|---|---|---|
| SC-40 | Several pictures in one message | Approved 2026-12-15. Owner: "i should be able to send multiple images with the same message uc currently it justs sends the message with the first image and thenm send s the others as individual texts". Text + N pictures (pasted, dropped or picked together) is ONE message holding all N, laid out as a grid (2 side by side, 3+ as a tiled block, click opens each full size); no text: still one message. One clock / tick for the whole message; it is stored all or nothing, so a cut connection never leaves a message with some pictures missing (same durability rules as today, offline queue included). Reply, copy text (SC-38), Trash and restore act on the whole message. In a batch (SC-30) each picture still gets its own "img n" and Save pictures keeps the order. Old messages are not merged. Tests: send text + 3 pictures online and offline, reload, restart: one message, 3 pictures, right order; failure in the middle of the upload leaves either the whole message queued or none. **Batch:** A |
| SC-41 | Stickers on messages with pictures | Approved 2026-12-15. Owner: "stickers should be available to be put on messages with images man". Read in chat as: a message that has pictures can also carry a sticker (picked from the sticker panel while pictures are attached, or added to a picture message already sent); the owner has not confirmed that reading, so first check what the sticker button does today when a picture is attached and report it in one line. The sticker sits with the message (it is not a second message), survives edit, Trash and restore, and works on the phone. Builds on SC-40's message layout. Tests: picture + sticker sent together and sticker added afterwards, online and offline; reload keeps both. **Batch:** A |
| SC-42 | Chat powers: the batch tools belong to the Backlog chat only | Approved 2026-12-15. Owner (screenshot of the divider button in the typing bar): "this batch thing should be a special feature designed for the feature backlog chat thats what i mean when i talk about chats with specific powers i dont mean necessarily ai powers i mean specific features like this". Today the divider button shows in every chat. Like the Bets chat (SC-39): chat menu → "Make Backlog chat" (one chat at a time, "Not the Backlog chat" to undo). Only there: the divider button, numbering, project and kind chips, Copy batch, Save pictures, Paste receipt, the sent / open row (SC-30 to SC-34). Every other chat loses the button and gains its space back. The chat that holds batch dividers today becomes the Backlog chat by itself at the update, so nothing changes for it; dividers already in other chats stay readable as plain lines. Written so a third power is one more entry in one list of chat kinds (Bets, Backlog), not new plumbing. Tests: button present only in the Backlog chat; the update marks the right chat; batch features all still pass there; a plain chat has no batch UI. **Batch:** B |
| SC-43 | Bets chat: every NBA game of the day in the games row | Approved 2026-12-15. Owner (screenshot of the row with 7 games): "there were more games this day s maybe pull these from the gauntlet maybe or calendarkit idk". The row shows games with a bet (SC-39); with bettracker BT-113 the feed carries the whole NBA slate. Show games with a bet first, as today, then the rest in a quieter style, in tip-off order; a ramble can be tied to any of them. The row never grows past one line (it scrolls sideways as today). Feed without the new field: the row is what it is today. Blocked: waits for bettracker BT-113. Tests: a stubbed feed with 2 bet games and 9 others shows 11 chips in that order; old feed shape still works. **Batch:** C |

## Candidate

| ID | Feature | Notes |
|---|---|---|

## SC-22 spec — SelfChat on the phone (approved 2026-12-09)

**Owner's requirements, all non-negotiable:** works on the phone; away from home and far from the PC (assume the PC is off); free; full functionality; no message and no image may ever be lost.

**What this replaces.** The earlier SC-22 line ("installable mobile experience with offline functionality"). It also replaces three invariants in `AGENTS.md` ("messages stay on this PC", "no accounts or cloud", "desktop-first"). Those stay true until switch-over (SC-22c); update `AGENTS.md`, `README.md` and `DECISIONS.md` in that batch, not before. Cross-device sync with two writers (I-1) stays an idea and is not part of this.

### Design

1. **One writer, in the cloud.** A cloud server is the only writer. It keeps the same append-only, checksum-chained log the PC has today, and hash-named, verified attachment files. PC and phone open the same web address.
2. **Host: Cloudflare free plan** (Workers for the server, D1 for the log and, for now, the attachments as base64 text in 256 KB chunks; R2 is not used (owner, 2026-12-10), see 16). Limits read from Cloudflare's docs on 2026-12-09: 100,000 requests/day; 10 ms CPU per request; D1 500 MB per database, 100,000 rows written/day, 5 million rows read/day, 7-day point-in-time recovery, 2 MB max row; R2 10 GB; 100 MB max upload. Over a daily cap, queries fail until 00:00 UTC; nothing is deleted. Re-check these limits at build time. **CPU headroom (owner, 2026-12-09):** aim for every request at 5 ms CPU or less on the real free plan, not 10; if a page of log records is above that, make the page smaller.
3. **Login.** The address is public, so nothing is served without a login. One owner, no sign-up. Must exist before any real message is uploaded.
4. **"Sent" means stored.** A new message is shown at once with a clock, on the desktop as well as the phone, and gets its tick only after the server confirms it stored that exact message (owner, 2026-12-10: a send from Brazil takes about 0.5 s to confirm). If the tab is closed while any message still shows the clock, the browser warns first. If the server refuses the message, it is not shown as sent: it goes back to the composer with a visible error. **No record over 100 KB** (owner, 2026-12-10; keeps a send within the 5 ms CPU aim): a message refused for size stays in the composer with a clear error and an offer to send it as a file attachment; it is never dropped.
5. **Offline send (the "clock").** With no connection the phone still accepts new messages and attachments: they show at once with a clock, wait in a queue on the device, and send by themselves when the connection returns; the clock becomes a tick. Each queued message has an ID made on the device so a retry can never create a duplicate, and it keeps the time it was typed. The device drops a queued message only after the server confirms it. Offline is send-only: editing, deleting, moving and pinning need a connection.
6. **Offline reading.** The phone keeps a read-only copy of recent chats for reading with no connection. It is never a source of truth and is never uploaded.
7. **PC copy.** `Start SelfChat.cmd` stays. While it runs, the PC pulls the whole log and every attachment into `Documents\SelfChat Cloud Copy` (owner, 2026-12-10: a new folder, so `Documents\SelfChat Data` stays untouched as the way back), verifies them, and keeps the dated, never-overwritten backups as today. The PC copy only grows: if the cloud ever returns a log that is shorter or different from what the PC has, the PC keeps its copy and shows a warning. With no internet the desktop app is read-only from this copy.
8. **Backup age warning.** The app shows when the PC copy last synced and warns when it is old.
9. **Second backup outside Cloudflare,** automatic, so phone-only messages are not held by one provider. Owner, 2026-12-10: a private GitHub repo filled every hour by a scheduled GitHub Actions job that pulls the log and attachments with a read-only token and commits them; it never deletes or rewrites history (fits GitHub Free; see `DECISIONS.md`).
10. **No permanent delete.** Deleting hides a message and puts it in Trash; the original line stays in the log and can always be restored. There is no empty-Trash or erase action; if the current source has one, remove it. Deleting a message never removes its attachment file.
11. **Guards.** The server has no operation that overwrites or shrinks the log. If a load ever yields fewer messages than before with no matching deletes by the owner, stop and show a blocking error. Unreadable data shows a blocking error, never empty chats (already true in v3).
15. **Big changes in parts, all or nothing.** An import or restore larger than 100 KB is sent as several staged parts of at most 100 KB. Staged parts are invisible to every device until one final commit record makes them all take effect at once; an upload cut off part-way can resume from the last stored part, and an unfinished one never shows. Tested with the connection cut in the middle.
16. **Attachment storage behind one interface** (put, get, verify, list, usage), so moving to R2 later is a copy job with no change elsewhere. For now attachments are in D1 only (owner, 2026-12-10). D1 stores base64 text, not BLOBs (D1 passes BLOBs as lists of numbers, about 30 times the CPU), in 256 KB chunks, one chunk per request (SC-22a: at most 3 ms CPU). The app warns when attachment storage is half full.
12. **Live updates** between devices: instant if the free plan allows it, otherwise a refresh every few seconds. Find out in SC-22a.
13. **Installable on the phone** from the home screen (the address is HTTPS).
14. **Retire the hosted Vercel site** (`selfchat-home.vercel.app`) at switch-over.

### Batches

**Batch:** SC-22a — Feasibility prototype. No real data. Prove on the free plan: appending to the checksum chain, loading and searching a log the size of the owner's, and attachment upload/download all fit in 10 ms CPU per request; how live updates can work. (The R2 card check was dropped on 2026-12-10: R2 is not used.) **Stop gate:** if anything does not fit, stop and report; choose another host before any further work.

**Batch:** SC-22b — Cloud server, storage and login, with the durability tests, against test data only. Nothing changes for the owner. Settings from SC-22a: log pages bounded to 256 KB, attachment chunks of 256 KB one per request, records and staged parts of at most 100 KB.

**Batch:** SC-22c — Migration, PC copy, second backup, switch-over. Copy the owner's data up; the cloud log is not byte-identical to the PC log (the import record is split), so verify message by message (every message's content matches the PC's current state) and attachment by attachment (SHA-256), not by comparing log files; list every message that points to an attachment and confirm the file exists (report any that are missing today, before switching). The desktop app switches to the clock-then-tick display (spec item 4) and the close-tab warning in this batch. The current `Documents\SelfChat Data` folder is left untouched as the way back. **Needs the owner's explicit approval at the moment of switching.** Owner's order for SC-22c (2026-12-10): (1) stop gate on the real free plan with throwaway data: login and an import in parts the size of the owner's log, over 10 ms means fix or stop; (2) settle the final address before any device signs in (`selfchat.alexlcb.workers.dev`); (3) second backup on GitHub, after checking it fits the free plan; (4) serve the app from the cloud, PC copy that only grows, staged parts in the PC storage code, clock-then-tick on desktop, no Empty Trash, backup age warning; (5) migrate and verify, `Documents\SelfChat Data` untouched; (6) stop and show the results before switching; do not retire the Vercel site or switch anything until the owner says yes. Staged parts are at most 20 KB (gate result).

**Batch:** SC-22d — Phone: offline send, offline reading, install, phone-width polish (layout already works to 360px since SC-24). Also SC-26 (share to SelfChat; check which phones support it first and report if the owner's does not), SC-27 (safety ticks: clock, one tick, two ticks; two ticks need the backup status from SC-22c) and SC-28 (opens ready to type).

### Tests (automated; manual only where automation is impossible)

Crash in the middle of a save; connection lost in the middle of a send; the same message sent twice; queued messages surviving an app restart; attempts to shrink or overwrite the log; cloud returning a shorter log to the PC; migration counts and checksums, message by message and attachment by attachment; a message over 100 KB refused and kept in the composer; a staged import or restore cut off in the middle (nothing shows, resume completes it); restore from Trash; a daily cap being hit. One manual check: the owner opens it on his real phone.

### What the owner does

Create the Cloudflare account; set the login; approve the switch-over; one check on the real phone.

### Not covered (the owner knows)

- A message still showing the clock is lost if the phone clears its browser data before it sends.
- On an iPhone the queue may only send when SelfChat is next opened (unverified).
- Messages are readable on Cloudflare's servers; no end-to-end encryption, because a lost key would lose every message.
- If Cloudflare changes or ends the free plan, the app is down until it is moved; data is safe in the PC copy and the second backup.

### Facts recorded 2026-12-09

`log.jsonl` is 1.66 MB; the attachments folder has under 300 files, about 10 MB (rough tally, largest 366 KB). The owner says he has 2,000+ messages and that about a fifth involve images.

## Product evaluation guardrails

- Preserve the fast capture loop: switch chat, paste/type, Enter.
- Avoid mandatory categorization, forms, titles, statuses, or extra clicks.
- Prefer capabilities that solve observed problems over speculative feature expansion.
- Verify actual SelfChat behavior in current source before claiming any candidate is absent.

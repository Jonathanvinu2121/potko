# POTKO — Developer Handover

**Version 2.0.3 · 23 October 2026; the redesign on branch `redesign-2.1` as of 31 December 2026.** This is the
complete picture for whoever takes POTKO over: what it is, what has been built and how, where everything lives,
what is weak or missing, how it scales, what to do next, and which decisions must be kept. Read it first. Then use
[`README.md`](README.md) for the detailed rules and the commands to run, and [`CHANGELOG.md`](CHANGELOG.md) for
what changed in each version.

**The restaurant runs 2.0.3 (branch `main`).** What is marked **[2.1]** below exists only on the branch
`redesign-2.1` and on the public demo, and is not released. [Section 21](#21-the-redesign-branch-redesign-21)
describes that branch as a whole; start there before you change a screen.

No password, PIN, connection string, setup code or private link is written here. The repository was made
**private** on 23 October 2026, was found public on 31 December 2026 and made private again the same day; keep secrets out of it anyway.

---

## Contents

1. [What POTKO is](#1-what-potko-is)
2. [Current state at a glance](#2-current-state-at-a-glance)
3. [Accounts, services and secrets](#3-accounts-services-and-secrets)
4. [History: how it got here](#4-history-how-it-got-here)
5. [Architecture: how it is built](#5-architecture-how-it-is-built)
6. [Data model](#6-data-model)
7. [Roles and permissions](#7-roles-and-permissions)
8. [How each part works](#8-how-each-part-works)
9. [Operations runbook](#9-operations-runbook)
10. [Testing and quality](#10-testing-and-quality)
11. [Limitations and known issues](#11-limitations-and-known-issues)
12. [Capacity and scaling](#12-capacity-and-scaling)
13. [Security review](#13-security-review)
14. [What to do next: must, should, could](#14-what-to-do-next-must-should-could)
15. [Decisions to keep](#15-decisions-to-keep)
16. [Engineering conventions](#16-engineering-conventions)
17. [Open items and pending decisions](#17-open-items-and-pending-decisions)
18. [Glossary](#18-glossary)
19. [Plan: one app for many restaurants (agreed direction, 23 Oct 2026)](#19-plan-one-app-for-many-restaurants-agreed-direction-23-oct-2026)
20. [Launch scope and timeline (agreed 24 Oct 2026)](#20-launch-scope-and-timeline-agreed-24-oct-2026)
21. [The redesign (branch `redesign-2.1`)](#21-the-redesign-branch-redesign-21)

---

## 1. What POTKO is

A restaurant point of sale with kitchen order tickets (POS + KOT) for a small group of restaurants (designed for
3 to 5 restaurants on one server). Waiters take orders on Android phones or tablets. Each kitchen sees its own
tickets the moment they are sent. The manager runs the floor, settles bills, approves sensitive requests with a
4-digit PIN, and manages the menu, staff, tables and reports.

It is built for Indian restaurants: rupees, GST shown as CGST + SGST, India time by default, and UPI, Paytm and
PhonePe as payment names.

**Five roles:** Admin, Manager, Cashier, Waiter, Chef. One app serves all of them; what a person sees depends on
their role and permissions (see [section 7](#7-roles-and-permissions)).

**Who uses it today:** one client restaurant is on a trial of the online server (they set up their restaurant
themselves with the first-run set-up). A public demo with sample data is used to show the product.

---

## 2. Current state at a glance

| Item | State |
|---|---|
| Version | **2.0.3** (Android versionCode 5), git tag `v2.0.3`, commit `e0a662c` |
| Online server (the client's) | `https://potko-server.onrender.com` on Render, free plan, Singapore. `/health` shows the version |
| Database | Neon PostgreSQL, free plan, Singapore (project "Potko") |
| Public demo | `https://potko-demo.onrender.com`: its own in-memory database with sample data and one-tap sign-in |
| Android app | `release/POTKO-2.0.3.apk`, built on the development laptop, installed by hand (not in git, not in a store) |
| Next version | **[2.1]** The redesign, on branch `redesign-2.1`: every page redrawn, pages of their own for a tablet and a desktop, the kitchen TV, and a restaurant's own way in, from signing up to its first order ([section 8.2](#82-first-run-set-up-and-new-restaurants)). Not released ([section 21](#21-the-redesign-branch-redesign-21)) |
| Source code | `github.com/Jonathanvinu2121/potko` (private). Branch `main` = the client's server, branch `demo` = the demo (shows the redesign), branch `redesign-2.1` = the work in progress |
| Tests | 92 server tests on `main`; on `redesign-2.1` 157 server tests and 116 tests of the app's own rules. Robots that use the pages like a person are on the development laptop ([section 10](#10-testing-and-quality)) |
| Client documentation | "POTKO Client Guide", a document in the owner's Claude account (install, set-up, daily use) |
| Keep-awake | The client's server stays awake 09:00 to 23:30 India time (free-plan workaround, [section 8.13](#813-keep-awake-on-the-free-plan)) |

---

## 3. Accounts, services and secrets

### Accounts (held by the project owner)

| Service | What is there | Notes |
|---|---|---|
| GitHub | Repository `Jonathanvinu2121/potko` | Private. GitHub Actions is enabled for one scheduled job (the morning wake-up) |
| Render | Workspace "Apex", Blueprint "Potko_mark1" made from [`render.yaml`](render.yaml): services `potko-server` and `potko-demo` | A push to `main` that changes `server/` redeploys `potko-server`; a push to `demo` redeploys `potko-demo` |
| Neon | Project "Potko", AWS Asia Pacific (Singapore) | An older, unused Neon project in Ohio may also exist |
| Claude | The client guide document | Update it with every release |
| Expo / EAS | Not used | Builds are made locally (see [section 9.6](#96-build-the-android-app-apk)) |
| Google Play / Apple | Not used | No store listing; no iOS build |

### Secrets: names and where they live (values are never written down here)

| Secret | Where | What it does |
|---|---|---|
| `DATABASE_URL` | Render › potko-server › Environment; on the laptop in `server/.env.online` (git-ignored) | Neon connection string |
| `JWT_SECRET` | Render (generated) | Signs sign-in tokens. Changing it signs everybody out |
| `SETUP_CODE` | Render (generated) | Typed once by the client on the first-run "Set up your restaurant" screen. The owner reads it in Render › Environment |
| `SIGNUP` | Render (optional; not set) | **[2.1]** Who may set up a restaurant on this server. Not set: only the first one, with the setup code. `code`: whoever has the setup code. `open`: anyone. See [section 8.2](#82-first-run-set-up-and-new-restaurants) before changing it |
| `KEEP_AWAKE_HOURS` | Render (optional; default `09:00-23:30`) | Opening hours for keep-awake; `off` switches it off |
| Demo logins and the demo approval PIN | Top comment of [`server/sql/seed.sql`](server/sql/seed.sql) (public) | **Demo data only.** Never load the seed on a real restaurant's database |
| Local settings | `server/.env`, `app/.env` (git-ignored; templates in `*.env.example`) | Local database address, a local `JWT_SECRET`, `DEV_LOGIN` |

### On the development laptop only (git-ignored)

| Folder | What it holds |
|---|---|
| `release/` | Built APKs (`POTKO-1.0.0.apk` … `POTKO-2.0.3.apk`), and **[2.1]** `POTKO-2.1.0-test2.apk` (versionCode 7), the redesign for testers. It opens the public demo, not the restaurant's server |
| `app/android/` | The generated Android project (made again by `expo prebuild`) |
| `.gradle-home/` | Gradle's cache and the low-memory build settings |
| `.avd/` | The Android emulator (virtual phone "potko") |
| `.tools/` | `cloudflared` (temporary public links for testing), small scripts that serve and share a test build, and **[2.1]** the robots that use the app like a person (`.tools/qa/`, [section 10](#10-testing-and-quality)). They are nowhere else: copy this folder when the laptop changes hands |
| `backups/` | JSON copies of the online database taken on 16 Oct 2026 before it was emptied for the client (old test data). Keep private or delete |
| `spec/` | The client's specification, design sheets, Figma exports and WhatsApp screenshots. **Not in git on purpose** (client material). Hand it over separately |
| `.claude/skills/` | Third-party design guidance used while building the screens. Not part of the product |

---

## 4. History: how it got here

| Version | Date | What it brought |
|---|---|---|
| 1.0.0 | 2026-10-07 | First test deployment on Render + Neon: waiter ordering, kitchen board, manager approvals |
| 2.0.0 | 2026-10-16 | The POS + KOT rebuild from a 21-section specification and the Figma "finals" design. Manager workspace (Overview, Tables, Payments & Approvals, More). Floors, dining areas and tables with split, merge, join and transfer. Kitchens with Accept, then Start preparing, then Ready. Menu with portions, add-ons, open price, tax and import. Staff with roles and per-person permissions. GST billing, approvals with a PIN, audit log, reports, first-run set-up for the client |
| 2.0.1 | 2026-10-16 | The client's own combined menu file (Item ID, Category ID), Staff ID everywhere, a page-by-page consistency pass |
| 2.0.2 | 2026-10-22 | The developer brief's two fixes (menu import left categories without dishes; a split broke up a seated party), the server kept awake during opening hours, the public demo |
| 2.0.3 | 2026-10-23 | The client's rule: a waiter who does not take payment never sees an amount and gets only Add Items or Close Table; the manager can reopen a closed table |

How requirements arrived: a written specification and design sheets (9 Oct), the Figma design (the "finals" section
is the design to follow; the owner has the link), several review rounds of phone screenshots with notes from the
owner, a developer brief (21 Oct) and client feedback over WhatsApp (22 Oct). **Where the owner's decisions differ
from the specification, the owner's decisions win.** They are listed in [section 15](#15-decisions-to-keep).

An early product brief listed ten features. Where each stands today:

| Feature | State |
|---|---|
| Order taking (dine-in, delivery, takeaway) | Built |
| Kitchen tickets (KOT) per kitchen | Built (on screen; not printed) |
| Flow-controlled kitchen display | Built (Accept → Preparing → Ready → Served) |
| Revenue protection (locks, approvals, audit) | Built |
| GST billing | Built (one configurable rate, per-dish override) |
| Table management | Built (areas, layout, split, merge, join, transfer) |
| Offline-first on the local network | **Not built.** The app needs the server; there is no offline queue |
| Dynamic UPI QR (Razorpay) | **Not built.** A UPI ID can be shown; payments are confirmed by staff |
| Hindi / Punjabi | **Not built.** English only |
| WhatsApp support with response times | **Not built** (a support process, not software). The client guide's support contact is still empty |

---

## 5. Architecture: how it is built

```
  Android app (Expo / React Native)          Web build (only for the public demo)
        │ REST: sign-in, loading, set-up, uploads
        │ WebSocket /ws?token=…: live actions and events
        ▼
  Node.js server: Express 5 + ws 8, one process            (Render)
        │ pg, a pool of 5 connections
        ▼
  PostgreSQL                                               (Neon)
```

**The rules of the system**

- **The server is the only source of truth.** Every change goes app → server (permissions and business rules are
  checked, inside one database transaction) → database → broadcast to every connected screen that may see it.
  Hiding a button in the app is never the security.
- **Live actions** travel over the WebSocket as `{ type, payload, id }`. The server answers each with an `ack`.
  A repeated `id` from the same person runs once (remembered for 10 minutes), so a double tap or a retry never
  doubles an order or a payment.
- **After every reconnect** the app calls `GET /sync` and redraws everything from the server's answer. There is
  no offline mode: while disconnected the app says so and its buttons wait.
- **What each person receives** is decided in one place, [`server/src/scope.js`](server/src/scope.js): a waiter
  gets only their dining areas, tables and orders; a chef only their kitchens' dishes; anyone who may not see
  prices gets no dish prices; a waiter who does not take payment gets no amount at all.
- **Money** is computed in one place, [`server/src/bill.js`](server/src/bill.js), in paise. Prices, add-ons and
  tax are copied onto each order line when it is ordered, so later menu or tax changes never alter a bill.
- **An order's status follows from its dishes** (`deriveOrderStatus` in [`server/src/orders.js`](server/src/orders.js)),
  except the states set by billing and the floor: paid, closed, cancelled, merged.
- **The database upgrades itself.** On every start the server applies any migration in `server/sql/migrations/`
  it has not run yet, each in one transaction. The server refuses to start on a database it does not understand.

**Technology**

| Part | What is used |
|---|---|
| App | Expo SDK 57, React Native 0.86, React 19.2, Expo Router (file-based screens), zustand (state), AsyncStorage, expo-print / expo-sharing (bills), expo-document-picker (menu files), expo-image-picker + expo-image-manipulator (pictures), Inter font, Material Community Icons. **[2.1]** Plus Jakarta Sans instead of Inter; the design's own drawings (`components/Glyph.js`, react-native-svg) instead of the icon font |
| Server | Node.js 20 or newer (Render runs 22), Express 5, ws 8, pg 8, bcryptjs (passwords and PINs), jsonwebtoken, read-excel-file / write-excel-file (menu import and its template) |
| Database | PostgreSQL. Locally, in the tests and in the demo: PGlite (PostgreSQL compiled to WebAssembly) with pglite-socket |
| Hosting | Render (server and demo), Neon (database), GitHub Actions (morning wake-up) |

**Code layout** (more detail in README › Where things are)

```
app/app/            screens (Expo Router): (auth), (waiter), (chef), (manager), [2.1] (setup); +not-found.js answers unknown addresses
app/src/screens/    screens shared by waiter and manager: BillScreen, OrderView, SplitTable, MergeTable, TransferTable
app/src/screens/tab/   [2.1] the waiter's pages on a tablet
app/src/screens/desk/  [2.1] the office's pages on a desktop
app/src/components/ the building blocks (Button, Chip, Card, BottomSheet, TableGraphic, FloorPlan, …)
app/src/store/      auth (with permissions), live (floors, areas, tables, orders, approvals), menu, draft, staff, settings, toast
app/src/lib/        api.js (REST), ws.js (live connection), orders.js (how an order is read), prices.js, format.js, …
app/src/theme/      tokens.js: every colour, radius and font size; [2.1] motion.js: every movement
app/scripts/        build-apk.js
server/src/         index.js (start), auth.js, permissions.js, scope.js, bill.js, orders.js, tables.js, settings.js,
                    importer.js, keep-awake.js, demo.js, routes/ (REST), ws/ (live actions)
server/sql/         schema.sql (version 1), migrations/002–007 ([2.1] –011), seed.sql (demo data)
server/test/        the tests
server/demo-web/    the web build served by the public demo
server/landing/     [2.1] the landing page with its film, at /welcome on the demo
.github/workflows/  wake-server.yml (morning wake-up)
```

---

## 6. Data model

All data belongs to a restaurant (`restaurant_id` on every row, and every query is filtered by it). Staff IDs are
unique across all restaurants (**[2.1]** within a restaurant).

| Table | Holds |
|---|---|
| `restaurants` | Name, `settings` (tax, service charge, round off, payment methods, discount presets, time zone, business-day start, service hours, devices), `profile` (address, GSTIN, bill footer, logo), order and KOT counters. **[2.1]** `code` (six digits a person types once on a new phone), `setup` (how far the set-up has got; empty for a restaurant from before), `practice_since` (set until it opens) |
| `users` | Name, Staff ID (`login_id`), role, password hash, PIN hash, `permissions` (per-person overrides), `access` (a waiter's areas and tables), `payment_access` (take / close / none), discount limit, active, deleted |
| `sessions`, `login_otps` | Sign-in sessions the server can end; one-time codes for roles that need them |
| `floors`, `dining_areas`, `tables` | The floor. A table has seats, layout position and status, the waiter holding it (`locked_by`), a parent (`parent_table_id`, for split parts) and `joined_to_id` (joined tables) |
| `kitchen_terminals`, `user_terminals` | Kitchens and the chefs assigned to them. **[2.1]** A kitchen's drawing (`icon`), `short_name`, `location`, `target_minutes` and `late_minutes` (empty: the restaurant's own delay alert) |
| `categories`, `menu_items`, `addon_links` | The menu. `code` is the Category ID / Item ID; portions (`sizes`), add-ons (`modifier_groups`), tax, kitchens, open price; Goes Well With links |
| `orders` | Type, table, waiter, guests, status, the bill's amounts as last worked out, discount, `bill_requested_at`, `at_counter`, `handed_over_at` (2.0.3: the waiter closed the table), payments total, paid and closed times |
| `order_items` | One line: dish name, portion, add-ons, quantity, unit price and tax copied at order time, status, kitchen(s), KOT, timestamps |
| `kots` | Numbered kitchen tickets, one per kitchen per send. **[2.1]** `note`: a note on everything that was sent together |
| `payments` | Payments and refunds: method, amount, status (successful / failed), reference, cash received and change |
| `approvals` | Discount, cancel, void and refund requests with their decision: `pending`, `approved`, `rejected`, **[2.1]** `withdrawn` (taken back by the person who asked) |
| `audit_logs` | Who did what, as which role, old and new values, reason. **A database trigger refuses any change or deletion** |
| `images` | Pictures, stored in the database (at most 400 KB each) |
| `imports` | Menu import history |
| `schema_migrations` | Which migrations have run |

**Statuses**

| Thing | Statuses |
|---|---|
| A dish (`order_items.status`) | `sent` → `accepted` → `preparing` → `ready` → `delivered` (served); also `unavailable` (the chef denied it), `removed`, `cancelled` |
| An order (`orders.status`) | Worked out from its dishes: `new`, `accepted`, `preparing`, `partly_ready`, `ready`, `delivered`. Set by actions: `paid` (table still seated), `closed`, `cancelled`, `merged`. Plus `handed_over_at`: closed by its waiter, bill at the counter |
| A table (`tables.status`) | `free`, `occupied` (being seated), `order_placed`, `preparing`, `ready`, `all_delivered`, `needs_payment` (bill requested), `paid`, `split` |

**Migrations**: `schema.sql` is version 1 (restaurants, users, one-time codes, tables, menu, orders, approvals,
audit log). `002_pos_manager` is the large version 2 change (dining areas, kitchens and their chefs, sessions,
KOTs, payments, images, imports, the audit trigger, and many new columns). Then `003` floors, join and split;
`004` the design's fields; `005` Category IDs; `006` Item IDs held only by dishes on the menu; `007` the Close
Table handover. **[2.1]** `008` a kitchen's drawing, short name, place and times; `009` the note on a ticket; `010`
requests that were taken back; `011` a code for every restaurant, its set-up and practice, and Staff IDs unique within a
restaurant. They add columns, allow one more status and loosen one rule, nothing else, so the 2.0.3 code still runs on a
database that has them. A rollback of the code is safe as long as the server holds one restaurant: 2.0.3 finds a person by
their Staff ID alone.

---

## 7. Roles and permissions

Each role starts from a preset ([`server/src/permissions.js`](server/src/permissions.js)). An admin can switch single
permissions on or off for one person. Every REST route and live action checks them on the server.

| Permission | Admin | Manager | Cashier | Waiter | Chef |
|---|:-:|:-:|:-:|:-:|:-:|
| See the Overview, every order and the floor | ✓ | ✓ | orders only | — | — |
| Manage any order (add items, split, merge, transfer, close) | ✓ | ✓ | — | own orders | — |
| Take payments | ✓ | ✓ | ✓ | if "Can take payment" | — |
| See prices / see bills | ✓ | ✓ | ✓ | see below | — |
| Approve requests with the PIN, refund | ✓ | ✓ | — | — | — |
| Tables, menu, staff (below manager), reports | ✓ | ✓ | — | — | — |
| Managers and admins, settings, audit log | ✓ | — | — | — | — |

**A waiter's payment permission** has three levels, set by a manager:

| Level | Bill | Amounts | When every dish is served |
|---|---|---|---|
| Can take payment | Sees it, takes the money | Sees bills; dish prices follow their "Sees prices" switch | **Bill & Payment** |
| Close table only | Never sees it | Never sees any amount | **Close Table** (the bill goes to the counter, the table is free) |
| No access | Never sees it | Never sees any amount | Nothing; a manager closes the table |

**Hierarchy:** a person sees and manages only the roles below their own; an admin sees everyone and is the only
one who can switch a manager's access off. A role change, deactivation or password reset signs the person out at once.

---

## 8. How each part works

### 8.1 Sign-in, sessions and tokens
- Sign-in is role + Staff ID + password ([`server/src/routes/auth.js`](server/src/routes/auth.js)). An email also works as the ID.
- A sign-in creates a row in `sessions`; the token (JWT, 12 hours) carries the session id, so the server can end one
  device or all of them. Every live action re-checks that the session is still valid (cached for 30 seconds).
- Five wrong passwords lock that sign-in for 1 minute, then 5, then 15. The same lock protects the approval PIN.
  These counters are kept in the server's memory, so a restart clears them.
- **[2.1]** A server can hold several restaurants. Each has a **restaurant code** of six digits. On a new phone a person types it
  once (`/start`) or opens the link or QR code their manager sent (`/join/<code>`); the phone then remembers its restaurant
  ([`app/src/lib/start.js`](app/src/lib/start.js)). The app sends the code with the sign-in, because two restaurants may both
  have a W-101. A server with one restaurant that takes no others asks nobody for a code: signing in there is as it was.
- **[2.1]** Wrong restaurant codes and new sign-ups are counted by the caller's address (`clientIp` in
  [`server/src/auth.js`](server/src/auth.js)). On Render that is `CF-Connecting-IP`, which the caller cannot write. Until
  December 2026 the first entry of `X-Forwarded-For` was believed, which anybody can make up.
- Roles listed in the restaurant setting `otp_roles` also need a one-time code, given to them by a manager (no SMS or email).
- **Developer mode** (`DEV_LOGIN=1` in `server/.env`): the first screen lists the people for one-tap sign-in. It is
  refused on any hosted server and through any tunnel, except the public demo's in-memory database.

### 8.2 First-run set-up and new restaurants
- An empty server shows **Set up your restaurant** in the app: restaurant name, `SETUP_CODE`, the admin's name,
  Staff ID, password and approval PIN. Once a restaurant exists the screen never appears again.
- The admin's Overview then shows **Getting started** (tables, menu, waiters, kitchens and chefs).
- Further restaurants on the same server: `npm run restaurant:add` (see README › Setting up a real restaurant).

**[2.1] From nothing to the first order, in the app.** The canvas has no boards for this part; it was designed in the same style.

| Step | Page | What happens |
|---|---|---|
| 1 | `/start` | The starting page: set up a new restaurant, type the code of the one you work in, or (on the demo) look around the sample one. The app opens here only where there is something to choose; on a server of one restaurant people still begin with their role. `GET /auth/start` says which it is |
| 2 | `/setup` | The restaurant's name and the admin's own sign-in, nothing else. `POST /auth/setup` makes the restaurant with a code of its own, one dining area and a Main Kitchen, and signs the admin in |
| 3 | `/setting-up` | Six short pages, each saved on its own, in any order, any of them left for later: **Your restaurant** (address, phone, GSTIN, as they stand on the bill), **Tables** (areas, and how many tables each has), **Menu** (suggested dishes, a spreadsheet, or typed in), **Kitchens** (which cooks what), **Staff** (everybody gets a Staff ID and a first password, told once, to send with the link or the code), **Bills and payment** |
| 4 | the whole app | **Practice.** Everything works from the first minute, but the restaurant is not open yet; the sidebar, the Overview and the set-up page say so |
| 5 | `/setting-up` | **Open for business** (`POST /setup/open`) asks first, then deletes the practice orders with their tickets, payments and requests, frees the tables and starts the numbers at 1. The menu, tables, staff and settings stay, and the audit log keeps an entry |

- Practice orders can be cleared **once**, on opening, and never when the first of them is more than 14 days old
  (`PRACTICE_DAYS` in [`server/src/routes/setup.js`](server/src/routes/setup.js)): then somebody has been trading without
  opening, and the orders are kept. A restaurant from before 2.1 counts as open, so nothing of it can ever be cleared.
- The server decides who may set up a restaurant (`SIGNUP`, [section 3](#3-accounts-services-and-secrets)). One address can make at
  most 10 an hour. Before setting `SIGNUP=open` on a real server, decide how owners are verified (19.7): today anybody who
  reaches the page could make one, with any name.
- The rules and words of the steps are in [`app/src/lib/setup.js`](app/src/lib/setup.js) and tested there; the suggested dishes in
  `lib/starterMenus.js` (names only, the owner types the prices); the pages in `app/app/(setup)/`, made of `components/SetupPage.js`.
- The same card with a Staff ID and password to hand over now also follows **Add staff** and **Reset password** on the ordinary
  staff pages.

### 8.3 The floor: areas, tables, locking
- Dining areas hold tables with a drawn layout. Floors exist in the database but the app shows them only when a
  restaurant has more than one.
- **One waiter per table.** Taking a table is one atomic `UPDATE`; a table taken without an order is freed after 5
  idle minutes by a sweep that runs every 30 seconds and skips the database when nothing is waiting.
- **Split** divides a table by seats into parts (T4 → T4.1, T4.2, at most 12). The seated party stays together on
  the first part with at least its seats (3 guests may keep 4); only free seats make more parts. **Merge** puts parts back together;
  **join** pushes whole tables together for one party; **transfer** moves a party to a free table at any time.
  All in [`server/src/ws/floor.js`](server/src/ws/floor.js).
- **[2.1]** After a transfer, merge or split there is no success page any more: the plan rings the tables and offers
  **Undo** in a line at its foot (`app/src/lib/tableMoves.js` does it, `store/floorNote.js` tells the plan). There is
  no Undo where two bills became one, or where going back would mean merging a partly paid bill; that is why joining
  two seated parties asks first. While a request waits for a manager, two bills cannot be merged; joining with a free
  table and splitting can.

### 8.4 Ordering
- Dine-in needs the waiter to hold the table. Each line is resolved against the menu **on the server** (price,
  portion, add-ons, tax), so the app cannot set a price (except an open-price dish, where the waiter types it).
- Each send makes one numbered KOT per kitchen. A dish can show at several kitchens.
- A waiter may edit or remove a dish until the kitchen starts preparing it. After that, taking it off needs a
  manager's approval: a cancel (still cooking or ready) or a void (already served).
- **[2.1] What it would cost, before sending:** `order.estimate { type, items, orderId? }`
  ([`server/src/ws/orders.js`](server/src/ws/orders.js)) runs the chosen dishes through the same sums as the real
  bill and saves nothing. Someone who may not see bills gets `{ bill: null }`. The app asks through `lib/useEstimate.js`.
- **[2.1] A note for the whole order:** `kitchenNote` on `order.create` and `order.addItems` is stored on the tickets
  of that send (`kots.note`) and travels with every dish as `kot_note`. The chef's ticket, the kitchen TV and the
  manager's order page show it on top.
- **[2.1]** Managers can take an order and hand it to a waiter, and can take a dish off from the order's page:
  at once before the kitchen started, else as a request (`components/TakeOff.js`).

### 8.5 Kitchen
- The chef's board has three tabs: **New orders** (Accept, or Deny dishes they cannot make, which tells the waiter),
  **Preparing** (Start preparing, tick each dish ready or All ready) and **Done**. Everything happens on the board.
- A chef sees only their own kitchens' dishes and can switch their dishes off when one runs out (My dishes).
- **[2.1] Accept has two ways** (the owner's rule): a tap accepts the ticket and leaves it waiting; a slide accepts it
  and starts it at once. Start preparing is a tap. A dish ticked ready by mistake is taken back with `chef.itemUndo`.
- **[2.1] Late is a kitchen's own number:** `target_minutes` and `late_minutes` of the kitchen, else the restaurant's
  delay alert, decide when a ticket turns amber and red, on the chef's board and on the TV alike (`lib/kitchen.js`).
- **[2.1] The kitchen TV** is described in [section 21.4](#214-the-kitchen-tv).

### 8.6 Bills, payments and refunds
- The bill ([`server/src/bill.js`](server/src/bill.js)): items total → discount (percent or fixed, with a reason;
  above the person's limit it waits for a manager) → service charge (dine-in only, optional) → tax per rate
  (added on top or included, shown as CGST + SGST halves) → round off → total. Dishes not served are never charged.
- A bill can be paid only when every dish is served or dead and no request is waiting for a manager. Payments
  can be split across methods; a failed attempt is recorded and changes nothing; the same payment sent twice is
  recorded once.
- A paid dine-in table stays **Paid** until someone taps Close Table (the guests have left). A paid bill never
  changes; money goes back only as a refund, approved with a PIN.
- Print and share use the device's own print dialog and share sheet (PDF). There is no direct printer link.
- **[2.1]** Whoever takes payments may also print or send the bill **before** it is paid (guests ask to see it). The
  audit log keeps these as `receipt.print` / `receipt.share` with `unpaid: true`. A chef or a "Close table only" waiter
  still cannot. *This changes a 2.0.3 rule and waits for the owner's confirmation.*
- **[2.1]** `GET /orders/paid-today` gives a person the bills of their own orders paid since the business day began
  (the tablet's Bills page, and printing one again).
- **[2.1] UPI:** the QR on the bill carries the amount and the order's number (`lib/qr.js` draws it, no package). The
  app is **not** told when it is paid: the staff member still confirms. The same holds for the card machine: the
  amount is typed there by hand.

### 8.7 Close Table without payment (2.0.3)
- For a waiter set to "Close table only": once every dish is served, their order offers **Add Items** or **Close
  Table** (Close Order for takeaway and delivery).
- `order.handover` ([`server/src/ws/billing.js`](server/src/ws/billing.js)) marks the order `handed_over_at`, asks
  for the bill (it appears in the manager's Payments, marked "Table closed"), and frees the table at once. From
  then on the order is locked for everyone: no items added, edited or removed.
- `order.reopen` (managers): puts the order back on its table, unlocked, and takes it out of Payments until it is
  closed again. Allowed only while the bill is unpaid **and** the table is still free: nobody seated and no newer
  order on that table since the closing. Otherwise the bill screen says why and the button is disabled.
- Paying a closed table finishes its order at once and never touches the table (it may hold new guests).
- Limits of this first version: a closed order that sat on joined tables comes back on its main table only; one
  that sat on a split part that has since been put away cannot be reopened.
- **[2.1]** "Pay later" on the waiter's tablet is the same action with `customerName` and `customerPhone`: who will pay.

### 8.8 Approvals and the PIN
- Discount above a limit, cancel, void and refund create an approval request. A manager or admin decides with
  their own 4-digit PIN, checked on the server (bcrypt hash, the lock in 8.1). Every decision is audited.
- **[2.1] On the spot:** a manager can approve on the device of the person who asked. `approval.deciders` lists who may
  (those with a PIN, the ones online first); `approval.decide { approvalId, approve: true, pin, by }` checks the PIN of
  the manager `by`, records the approval in **their** name and notes whose device it was. Wrong tries there lock that
  device's user only. Only the person who asked can bring a manager in, only to approve, and only as it was asked.
- **[2.1] Taking it back:** `approval.withdraw { approvalId }` by the person who asked, while it waits.
- **[2.1]** Each entry of an order's `pending_approvals` also carries `payload`, `requested_by`, `requested_by_name`,
  `requested_by_role` and `requested_at`. For a person who sees no amounts, `scope.js` takes the amounts out.

### 8.9 Menu and menu import
- Categories, then dishes, each dragged into order and switched on and off (asked first). A dish has an Item ID,
  portions, add-ons, open price, tax, its kitchens and Goes Well With.
- **Import** ([`server/src/importer.js`](server/src/importer.js), [`server/src/routes/import.js`](server/src/routes/import.js)):
  the client's template (Excel with a "Menu Import" and a "Read Me" sheet, or CSV), at most 5 MB and 2,000 rows.
  Every row is checked and previewed first; then the import runs as one transaction, one at a time per restaurant.
  A new category is created only together with at least one saved dish. The column list is in README › Importing the menu.
- **[2.1]** On a desktop the file can be dropped on the page and every row is shown in a table with its problems. The
  phone's and the desktop's page are drawn from one place, `lib/useMenuImport.js`.
- **[2.1]** Dishes can be moved to another category; choosing a kitchen for a category sends all its dishes there.

### 8.10 Pictures
- Stored in the `images` table, at most 400 KB each; the app shrinks them before uploading.

### 8.11 Reports and the business day
- Reports (Overview, Sales, Menu, Orders, Staff, and one person's numbers) are worked out from the orders when asked.
- "Today" is the restaurant's business day: from `day_start` (default 05:00) in its time zone (default Asia/Kolkata).
- **[2.1]** Every number is compared with the period before it, and an unfinished day with yesterday **up to the same
  time**. Hours worked count a person once, however many devices they are signed in on. Own dates are picked on a
  calendar, and on a desktop every report can be saved as a CSV file (`lib/csv.js`).
- **[2.1]** `GET /terminals/pace?ids=1,2` gives the average ticket time at some kitchens today and yesterday up to the
  same time, for the kitchen TV. A chef may ask about their own kitchens, the office about any.

### 8.12 Audit log
- `audit()` in [`server/src/orders.js`](server/src/orders.js) is called for every sensitive action. A trigger in the
  database (migration 002) refuses to update or delete any audit row.

### 8.13 Keep-awake on the free plan
- Render's free plan puts the server to sleep after 15 minutes without a request or WebSocket message; the next
  phone then waits about a minute. An open app pings every 25 seconds, which keeps the server awake.
- Within `KEEP_AWAKE_HOURS` (default 09:00–23:30 India time) the server also requests its own `/health` every 5
  minutes ([`server/src/keep-awake.js`](server/src/keep-awake.js)). `/health` never touches the database, so the
  database can still sleep.
- A sleeping server cannot wake itself: [`.github/workflows/wake-server.yml`](.github/workflows/wake-server.yml)
  wakes it at 08:52 and 09:07 India time. **When the opening hours change, change both** (the Render variable and
  the two times in the workflow, which are in UTC).
- Off on a laptop and on the demo. **Switch it off once the server is on a paid plan** (`KEEP_AWAKE_HOURS=off`, and
  disable the workflow), because paid services never sleep.

### 8.14 The public demo
- [`server/src/demo.js`](server/src/demo.js) runs the same server on an in-memory database (PGlite) filled from
  `seed.sql`, and serves the web build (`server/demo-web`) from the same address with one-tap sign-in. It never
  reads `DATABASE_URL`, so it cannot reach a restaurant's data. Everything resets whenever the service restarts.
- **[2.1]** At one address the app's pages and its calls to the server share names: `/overview` is a page when the browser
  opens it and data when the app asks for it (`server/src/index.js` goes by the `Accept` header). So there the server tells
  the browser to keep no answer to a call, else going back would show raw data instead of the page; and the app fetches
  the files it saves (menu templates, reports) instead of opening their address. In development the app and the server have
  two addresses and none of this shows: **test the finished build from the server itself** (`POTKO_WEB_DIR`, section 10).
- The database is prepared at build time (`npm run demo:snapshot` writes `demo-db.tgz`), so a start takes about
  a second here (ten times as long on the free plan's tenth of a CPU).
- **Keep it on Node 22** (`NODE_VERSION` in [`render.yaml`](render.yaml)). Measured on 26 December 2026: at most 400 MB
  there, but 860 MB on Node 25, which compiles the in-memory database more greedily; the free plan has 512 MB.
- **[2.1]** Anybody can set up a restaurant of their own there (`demo.js` sets `SIGNUP=open`), beside the sample one. It is gone at
  the next restart, and the pages say so. A new visitor starts at `/start`; `/role` still opens the one-tap list of the sample
  restaurant, whose code is written in `demo.js`. The demo holds at most 150 restaurants.
- In the demo data, Maya takes payment and Amit is "Close table only", so both waiter flows can be shown.
- **[2.1]** The demo starts with two months of made-up business ([`server/src/demo-history.js`](server/src/demo-history.js)),
  so its reports and comparisons have something to show. The build makes them up to a week ahead (`prepareHistory`); a start
  moves all dates by whole weeks, so weekends stay weekends, and takes out what has not happened yet (`bringUpToDate`).
  It serves the landing page at `/welcome`. Its UPI ID is made up
  too (`downtown@example`): the bill shows a real QR code, but no bank has that handle, so nobody can pay a stranger by trying it.

---

## 9. Operations runbook

All commands are for Git Bash on Windows (the development laptop) unless said otherwise.

### 9.1 Run it locally
```bash
cd server && npm run db:local      # local PostgreSQL (PGlite) on port 5433, data in server/.pgdata
cd server && node src/index.js     # API on port 4000 (applies migrations at start)
cd app && npx expo start --web     # the app in a browser (or the "potko-web" preview on port 8081)
```
`server/.env` needs `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5433/postgres`, a long random
`JWT_SECRET`, and `DEV_LOGIN=1` for one-tap sign-in. The local database holds the owner's own test data; test on
free tables and close what you open.

If the local database refuses every connection after a crash, restart `db:local`, then the API. A database folder
damaged by a hard kill can only be rebuilt (delete `server/.pgdata`; it is recreated from the seed).

### 9.2 Tests
```bash
cd server && npm test     # 92 tests ([2.1] 157)
cd app && npm test        # [2.1] 116 tests of the app's rules, a few seconds, no phone or server needed (Node 22.15 or newer)
```
Run them after every server change and before every release. Every test file starts a database of its own. A laptop
with little memory runs out of it when all files start together; then run them in two parts:
```bash
cd server
node --test test/api.test.js
node --test --test-concurrency=2 $(ls test/*.test.js | grep -v api.test)
```

### 9.3 Deploy the server
- Push to `main`. Render rebuilds `potko-server` when anything under `server/` changed, applies new migrations at
  start, and switches over when `/health` answers. Check: `https://potko-server.onrender.com/health` shows the new
  `version` (from `server/package.json`).
- Rollback: Render can roll back to recent deploys (Render dashboard › the service › Events). Migrations only go
  forward; so far every migration adds tables or columns, which older code ignores.

### 9.4 Release checklist (server and app always go together)
1. Change the code; `npm test` passes.
2. Bump the version: `app/app.json` (`version` and `android.versionCode` + 1) and `npm version X.Y.Z --no-git-tag-version`
   in `server/`. Write the `CHANGELOG.md` entry.
3. If app code changed, rebuild the demo's web app (9.5).
4. Commit on `main`, tag `vX.Y.Z`, push `main` and the tag. Wait for `/health` to show the version.
5. Move `demo` to the same commit and push it (`git branch -f demo main && git push origin demo`); check the demo.
6. Build the APK (9.6), check it, give it to the restaurant to install on **every** phone.
7. Update the client guide.

### 9.5 Update the public demo
```bash
cd app && EXPO_PUBLIC_API_URL=same-origin NODE_ENV=production npx expo export --platform web --output-dir ../server/demo-web --clear
```
Commit `server/demo-web` and push the `demo` branch. Use `--clear`, or the build can keep an old address.

### 9.6 Build the Android app (APK)
```bash
cd app
CI=1 npx expo prebuild --platform android --no-install   # after a version bump, an icon change or a new native package
git checkout -- package.json                              # prebuild rewrites the android/ios scripts; put them back
npm run apk -- https://potko-server.onrender.com           # → release/POTKO-<version>.apk
```
- Needs the Android SDK and **JDK 21** (the laptop's default JDK 24 is refused; the script picks JDK 21). Gradle
  downloads hang over IPv6 on some networks: the script sets `-Djava.net.preferIPv4Stack=true`.
- A full build takes 20 to 30 minutes on the laptop (7.3 GB of memory). **Never run the emulator during a build**:
  the C++ step then runs out of memory. A stopped build resumes where it stopped.
- `npm run apk` only runs prebuild when `app/android` is missing, and the Android version number comes from the
  last prebuild. **Never edit `app/android` by hand** (it is generated from `app.json`; see `app/AGENTS.md`).
- Check a new APK: `aapt2 dump badging` (version name and code), `apksigner verify --print-certs` (same certificate
  as the last release, or phones must uninstall first), and that the built-in address is the right server.
- The APK is signed with the standard Android **debug** key (see [section 13](#13-security-review)). Package name
  `com.potko.app`.

### 9.7 Set up or reset a restaurant's database
- A new restaurant on an empty database: `npm run db:schema`, give the client the `SETUP_CODE`, they use the app's
  first-run screen. Never run `db:setup` (it loads the demo data) on a real restaurant.
- **[2.1]** From there the app leads the admin through the rest (8.2). Several restaurants on one server: set `SIGNUP=code` on Render,
  and whoever has the setup code can set one up. From the second restaurant on, everybody on a **new** phone is asked for their
  restaurant code. The 2.0.3 app cannot send one, so first put the new app on every phone.
- **[2.1] The only admin forgot the password.** Nobody in the app can give them a new one. Make sure it is really them (call the
  restaurant on a number you know), then `npm run password:reset -- A-101 436175` (Staff ID, restaurant code) against that
  database. It says the new password once, signs them out everywhere and leaves an entry in the audit log. Without the code it
  lists the restaurants that have this Staff ID, which is also how to find a lost restaurant code.
- `npm run db:clear -- --yes` empties a database (asks no questions after `--yes`; take a backup first).
- Run any script against the online database by passing `DATABASE_URL` for that one command. Never print it.

### 9.8 Change the opening hours (keep-awake)
Render › potko-server › Environment › `KEEP_AWAKE_HOURS` (for example `10:00-23:00`; `18:00-02:00` runs past
midnight; `off` stops it). Then move the two cron times in `.github/workflows/wake-server.yml` to just before
the new opening time (cron is in UTC; India is UTC+5:30).

### 9.9 Backups
**Nothing is backed up automatically today.** Until that changes, take a copy before any risky change (a release
with a migration, a clear) with `pg_dump` against the online database, and look up Neon's own restore window
for the plan in use. See [section 14](#14-what-to-do-next-must-should-could).

### 9.10 Logs and monitoring
Server logs are in the Render dashboard (service › Logs). There is no error tracking or uptime alerting yet.
`/health` answers `{ ok, version, keepAwake: { hours, lastPing } }` and is safe to poll (no database access).

### 9.11 Sharing a test build from the laptop
`.tools/` holds `cloudflared` for a temporary public link to the laptop's server and web build (see README and the
scripts there). These links die with the laptop session; use the public demo for anything lasting.

---

## 10. Testing and quality

**Server tests** (`server/test/`, Node's built-in test runner). Each test file starts the real server on a free port
against a throwaway in-memory PostgreSQL (PGlite) with every migration and the demo data, signs people in, and
drives it through REST and live WebSocket actions, exactly like the app.

| File | Covers |
|---|---|
| `api.test.js` | Permissions and the staff hierarchy, table access and locking, KOT routing, the kitchen flow, add-ons, discounts and approvals, the PIN lock, payments, merge, join and transfer, floors, paid bills staying fixed, open price, sessions, reports, developer sign-in, the audit log |
| `bill.test.js` | The bill arithmetic: discounts, service charge, tax included or added, round off |
| `importer.test.js`, `menu-import.test.js` | Reading menu files; importing into new and existing categories (the brief's cases) |
| `split.test.js` | Splitting with a seated party, re-cuts, bill splits |
| `setup.test.js` | First-run set-up with the setup code |
| `keep-awake.test.js` | Opening hours, past midnight, where keep-awake stays off |
| `close-table.test.js` | 2.0.3: no amounts for a "Close table only" waiter, Close Table, Reopen and its limits, paying a closed table |
| `estimate.test.js` | **[2.1]** The estimate equals the real bill, on its own and on top of an order; who gets none |
| `tablet-bill.test.js` | **[2.1]** Approving on the waiter's device, taking a request back, paid-today, pay later with a name |
| `office.test.js` | **[2.1]** Kitchens, categories, areas and tables as the desktop's forms save them; the kitchen's ticket times |
| `restaurants.test.js` | **[2.1]** Several restaurants on one server: who may set one up and how often, the code at sign-in, the same Staff ID in two of them, the six steps, made-up passwords, practice and opening. It tries every address and every live action on one restaurant as a person of another, and none may get through |
| `reports.test.js`, `demo-history.test.js` | **[2.1]** The reports' numbers and comparisons; the demo's two months of business |
| `upgrade.test.js` | **[2.1]** A database as 2.0.3 left it, in the middle of a day, brought up to date by the server at its start; the day goes on |
| `demo-web.test.js` | **[2.1]** The app and the server at one address: which answer an address gives, and what a browser may keep |
| `hierarchy.test.js` | **[2.1]** A person of a higher rank is shown to a lower one only by role |

**[2.1] App tests** (`app/test/`, `npm test` in `app/`). They read the app's own files in Node, without a phone, a browser or
a server, and take a few seconds. `load.mjs` makes that possible: it fills in the `.js` that Metro's imports leave out and
gives empty stand-ins for React Native and Expo. Files with JSX cannot be read this way, so **a rule belongs in `src/lib`,
not inside a component**.

| File | Covers |
|---|---|
| `words.test.mjs` | Amounts (Indian grouping, paise, lakh and crore), names of tables and orders, times |
| `bills.test.mjs` | What an order and its bill wait for, what is still to pay, the lines above the total, the printed bill |
| `tables.test.mjs` | Split and joined tables as one unit, who may serve which table, the staff form |
| `split.test.mjs`, `bigTable.test.mjs` | How a table's seats are shared out; where a merged table stands on the plan and how large it is |
| `drag.test.mjs` | Rows put in order by dragging: how they stand while the server is being told |
| `kitchen.test.mjs` | Stages, late times, progress; how the kitchen TV splits and packs its tickets (4,000 made-up kitchens) |
| `setup.test.mjs` | Where the app opens before anybody has signed in; what each step of the set-up says, suggests and asks for; the suggested dishes; what a new person is sent; the sample bill beside the server's |
| `reports.test.mjs`, `forms.test.mjs` | Dates, comparisons and exports; the dish form, the GSTIN |
| `qr.test.mjs` | Every QR code read back by a decoder of its own, also with the logo over it |
| `shown.test.mjs` | Pages behind the one in front rest, are told once when they come back, and keep their own address |
| `pages.test.mjs` | Every address in the code leads to a page; no two route groups share one; every step of the header's path can be opened |
| `server.test.mjs` | Every REST address and live action the app uses exists on the server, and the other way round; the audit log has words for every entry |
| `source.test.mjs` | Names used but never defined, imports and functions nobody uses, lists that swallow a tap while the keyboard is open, fields outside `FieldScroll`, colours outside the theme |

**The app's tests at 2.0.3 were done by hand**, in the browser preview and on the Android emulator, at every release.

**[2.1] Robots use the app like a person.** They open the web build in Chrome as several people at once, press and type,
and after each step compare the page with the server. They live in `.tools/qa/` on the development laptop only
(git-ignored; **worth moving into the repository**). Each runs against a throwaway server with sample data
(`qa-demo.js`, port 4000) and never against the online one.

| Robot | What it goes through |
|---|---|
| `final-web.sh [step 1-5]`, `final-android.sh [step 1-6]` | **Before a release:** the whole pass, one after the other, on a finished build. Web, 30 minutes: the server's tests, the kitchen TV, the round below on the demo, a day with several people, a new restaurant. Android, 75 minutes: starts the emulator and the server itself, runs every robot below, gives one with faults a second try, stops everything. Results in `.tools/logs/final-web.txt` and `final-android.txt`; each ends with "final done" |
| `rounds.sh` | **Start here:** everything below for the web, two robots at a time, in an order in which they do not disturb each other. About 20 minutes. With `APP=http://localhost:4000` and the test server started with `POTKO_WEB_DIR=<a finished build>` it runs as the demo does, app and server at one address, which is closer to what people get |
| `run-pair.sh` (`flow-new.js`, `live.js`) | A day from seating to closing with several people, and whether open screens follow what others do. About 8 minutes; needs a server without history |
| `desk.js <part>` | The office on a desktop: `staff settings password kitchens menu areas setup drags compose away pay pay2 discount queue plan recut import help takephone` |
| `tablet.js <part>` | The waiter's tablet: `dinein serve moves lists low amit plan again newbie cancel away adding approve discount` |
| `chef-check.js`, `tv-scene.js` + `tv-check.js` | The two ways to accept; a busy kitchen on the TV |
| `tv-look.js <name>`, `tv-banner.js <name>` | Pictures of the kitchen TV, and of its "new order" banner, at several sizes; `960x540tv` poses as an Android TV (`TV=1` for `tv-check.js`) |
| `moves-boards.js <who> <w>x<h> <name> [look] [actions transfer merge split]` | Table actions, Transfer, Merge and Split with their Undo, a picture of each step to lay beside its board |
| `tab-states.js`, `big-split.js`, `undo-taken.js`, `drop-check.js` | What no board shows: a paid or joined table, a table of 8 and of 12 split, Undo when somebody has taken the old table, a dragged row on a slow connection |
| `moves-all.js`, `waiting-tables.js`, `filter-check.js`, `filter-areas.js`, `receipts.js`, `dates-check.js`, `car-trail.js`, `desk-pin.js`, `added.js`, `hover-check.js` | One thing each, on the widths where it exists |
| `resting.js`, `hidden-pages.js` | What a page shows the moment somebody comes back to it; the Tab key and a screen reader find only the page in front |
| `browser-back.js` | The browser's own Back and Forward lead to the page seen before, also from one section to another |
| `cost.js [office phone waiter tablet chef tv]` | How many milliseconds each page works for one change made by somebody else. On the laptop, finished build: 1 to 45, the kitchen TV 46 |
| `android/js-cost.js <label> [phone\|desk]` | The same on Android: the time the app's own thread works for one change, with several pages visited. Run it with the build before a change and the one after |
| `new-restaurant.js` | **The whole way of a new restaurant:** the starting page, signing up, the six steps, waiter and chef signing in on their own phones, a practice order to its payment, opening. `HALF=1` and `HALF=2` are its two halves, `SIZE=phone\|tablet\|desk`, `THEME=dark\|contrast` |
| `new-around.js [steps] [ways] [staff]`, `new-join.js` | What surrounds it: loading a step again, leaving with something typed, Later, going to the menu page and back, sign-ins handed over; the link and the QR code, which only a server that serves the app has |
| `demo-smoke.js [address]` | The demo opened like a visitor: the landing page and film, sign-in, going back, loading again, a file saved, reports, the phone, tablet and kitchen pages |
| `long-names.js set`, then `phone\|tab\|desk\|tv` | Very long names of dishes, people, places and guests on about 110 pages: text beside the page, over other text, squeezed or cut. With `--plain` the ordinary names, so what is cut then is cut every day. Needs a fresh server; `names-all.sh` starts one for each and does it all, in about 6 minutes |
| `new-day.js` | The pages in the first minutes of a business day, when every number is still zero (moves the start of the day and puts it back) |
| `contrast-scan.js` | The contrast of every word on a page, in each theme |
| `android/build-test.js` | Builds the app for a phone (or, with `ARCH=x86_64`, for the emulator) against the test server |
| `android/pages.js <folder> <phone\|tablet\|tall\|desk\|tv> <person>` | Opens every page of a role on Android and stops at a crash |
| `android/touch.js <part>` | Real touches and the real on-screen keyboard: an order taken, cooked, served and paid; every form typed in |
| `android/setup-touch.js [signup] [steps] [open] [join]` | A new restaurant set up by touch: every field above the keyboard, prices on the number pad, Back asking before something typed is lost, Android's share sheet with a sign-in, then a second phone with the code and the link |
| `android/tables-touch.js [phone] [wide] [tall]` | A party moved, joined and split by touch, each taken back with Undo; the floor plan's filter |
| `android/touch-wide.js`, `wide-looks.js`, `one-tap.js` | Typing on a wide tablet; one tap that counts while the keyboard is open |
| `android/touch-more.js`, `back-check.js` | Holding, dragging, printing, sharing, files, photos, the back gesture, the TV staying awake |
| `android/tv-touch.js` (`tv-android.sh` starts a server and a busy kitchen for it) | The kitchen TV on Android at a television's size: the screen kept on, Recall, the way back, what the page costs at rest. Needs a build made with `EXPO_PUBLIC_SCREEN=tv` |
| `android/boot.sh [apk]` | Starts the emulator offline, installs a build and says when it has settled |
| `android/rest-check.js`, `arrive.js` | A page is up to date the moment it comes back; every address arrives, and how fast |
| `android/still.js [who] [route …]` | What moves on a page while nobody touches it. Only the kitchen screen's clock should |
| `demo-final.sh build\|serve` | The demo built anew and started by its own program; then `demo-smoke.js http://localhost:4000` and `rounds.sh` against it |

Scanners read the code instead (`.tools/`): `undef.js` (names that do not exist), `tokens.js` and `glyph-scan.js` (colours and
drawings that do not exist), `ring-scan.js`, `choice-scan.js` and `onprimary-scan.js` (chosen marks and words lost in the high
contrast theme), `hover-scan.js` (desktop buttons that do not answer the mouse; movement that ignores "less motion"),
`native-scan.js` (what a browser forgives and a phone does not: a number left in a `View`, a role Android does not know),
`tap-scan.js` (lists that swallow the first tap while the keyboard is open).
Run them after every change to the app; each takes seconds.

**What only the Android build showed** (a browser forgives all of it, so run the Android robots before every release): a
manager on a large tablet had the app close at once; the kitchen TV lay under the status bar; a field low on a page was
hidden behind the main button while typing; the first tap with the keyboard open only closed the keyboard.
Traps in these robots: any key sent through `adb` (`keyevent`, `input text`) turns the on-screen keyboard into a small bar
until the emulator restarts, so `touch*.js` only touch; the emulator needs a few minutes after its start (the first receipt
made into a PDF after that took over 40 seconds, the next was quick); never run two robots on one phone; and going from the TV
size straight to a large tablet's can freeze the emulator's own system, so put it back to the phone size in between. The
clocks on the kitchen TV change every second, so Android's screen reader tool (`uiautomator`) finds no quiet moment there and
gives up: `tv-touch.js` touches that page by position and asks the server. A robot that fails once and passes the second time
usually came before the slow emulator had drawn the page; look at its picture before looking for a fault.

**Never tested:** printing on paper, a real phone, tablet or television, iOS. Do these by hand before a release.

**Release checks used so far** (scripts that are not in the repository; worth adding under `server/scripts/`):
11 checks against the demo (page, same-origin API, sign-in, import preview, split rule), 7 checks of the 2.0.3
flow on the demo, and a load test (many waiters sending orders at the same second).

---

## 11. Limitations and known issues

**Hosting**
- The free Render plan: 0.1 CPU and 512 MB, sleeps after 15 minutes without use (the keep-awake covers opening
  hours), may restart at any time (the phones reconnect by themselves).
- All free services of a Render workspace share **750 running hours a month**; if they run out, Render suspends
  every free service until the 1st, the client's server included. The client's server uses about 460 hours with the
  keep-awake. A phone or tablet left open on POTKO overnight also keeps the server awake, and so does every visit to
  the demo. Two services awake around the clock would exceed the limit.
- Neon free: 1 GB of storage, 100 compute-hours a month, 5 GB of data out. The database sleeps after 5 idle
  minutes (pings do not touch it).

**Product**
- **No offline mode.** Without internet, nothing can be ordered.
- **No push notifications.** Alerts (sound, vibration, banners) work only while the app is open.
- **No printer integration.** No kitchen ticket printing, no thermal bill printer; the device's print dialog only.
- **No payment gateway.** UPI, card and wallets are confirmed by the staff member; no dynamic QR. **[2.1]** The UPI QR
  carries the amount, but nobody tells the app when it is paid.
- **No SMS, email or WhatsApp.** New logins, reset passwords and one-time codes are passed on by a manager.
- **English only.**
- **Android only** in practice. iOS has never been built (it needs an Apple developer account); the web build is
  used only for the demo.
- **Manual app updates.** Each release means installing a new APK on every phone; there is no store listing and
  no over-the-air update.
- **One tax rate per restaurant** (with per-dish overrides), shown as CGST + SGST. The bill format and GSTIN
  printing have not been checked by an accountant.
- A dish marked ready by mistake cannot be un-marked from the kitchen board (**[2.1]** solved: Undo). Custom report dates
  are typed as year-month-day (**[2.1]** solved: a calendar).
- **[2.1]** Parts of the new design that have no data behind them were left out. They are listed in
  [section 21.6](#216-what-the-boards-show-that-does-not-exist).

**Known issues to tell the client**
- **Install 2.0.3 on every phone.** The 2.0.3 server no longer sends amounts to "Close table only" waiters; on an
  older app those waiters would see ₹0 on a bill screen.
- **Close Table frees the table at once**, so a waiter should close it when the guests are leaving, not while
  they are still eating.
- Wrong-password and PIN locks, the duplicate-action memory and who is online live in the server's memory and
  reset on a restart.

---

## 12. Capacity and scaling

**Measured** on the free plan (the demo: 0.1 CPU, database on the same machine):

| Load | Result |
|---|---|
| One order | Confirmed in about 0.3 s |
| 5 orders sent at the same second | About 1.2 s each |
| 15 orders at the same second | About 4 s each (9 s from cold) |
| Sustained | About 50 complete orders a minute (seat, order, cook, serve, bill, pay, close) |
| Storage | About 5.5 KB per complete order: 1 GB holds roughly 190,000 orders |

A single restaurant's busiest hour is far below this. The weak points are sleeping, the shared free hours, and
0.1 CPU when many phones reconnect at once.

**Stages**

| Stage | When | What to change |
|---|---|---|
| 1. First paying restaurant | Now, before the restaurant depends on it | Move `potko-server` to Render Starter (about $7 a month as of October 2026: 0.5 CPU, never sleeps). Set `KEEP_AWAKE_HOURS=off` and disable the wake workflow. Add backups and uptime monitoring. Sign the APK with a private release key |
| 2. 3–5 restaurants (the design target) | As restaurants are added | A bigger instance if CPU is the limit (Render Standard, 1 CPU / 2 GB). Neon's paid plan for an always-on database, more storage and longer restore history. Watch slow queries (`pg_stat_statements`) and add indexes. Over-the-air updates for JavaScript-only changes. Crash reporting |
| 3. Tens of restaurants | Growth | More than one server process (see below), pictures in object storage with a CDN instead of the database, reports pre-aggregated per day, rate limiting on REST |
| 4. Beyond | Expansion | Several regions, store distribution (Play Store, App Store), per-country tax and currency |

**What must change before running more than one server process.** Today the server keeps some state in memory,
which only works with one process:

| State | Where | Replace with |
|---|---|---|
| Open WebSocket connections and the broadcast (`emit`, `toEach`) | `server/src/ws/events.js` | A shared message bus (for example Redis pub/sub), so an action on one process reaches screens connected to another |
| Duplicate-action memory (`recent`) | `server/src/ws/events.js` | Redis with a 10-minute expiry, or a database table |
| Wrong-try locks | `server/src/auth.js` (`attempts`) | Redis or a database table |
| Who is online | `server/src/ws/events.js` | Redis |
| Stale-lock sweep | `server/src/ws/tables.js` | Safe to run on every process (plain SQL), or run it on one |

Everything else is already shared through PostgreSQL, and every query is scoped by `restaurant_id`, so
restaurants can later be moved to separate databases if needed. The pool is 5 connections per process; use Neon's
connection pooler when there are several processes.

---

## 13. Security review

**In place**
- Every rule and permission is checked on the server; screens receive only what their user may see (`scope.js`).
- Passwords and PINs are bcrypt hashes. Sign-in and the PIN lock after 5 wrong tries.
- Sessions can be ended per device or for everyone; deactivating someone signs them out at once.
- Money is computed on the server from the menu; paid bills never change; the audit log cannot be altered.
- Uploads are limited (JSON 100 KB, menu files and pictures 8 MB per request, pictures 400 KB, menu files 5 MB).
- Developer sign-in is refused on hosted servers (except the in-memory demo) and through tunnels.
- **[2.1]** Restaurants on one server cannot see each other: a test calls every address and live action across the border. Wrong
  restaurant codes lock like wrong passwords, and new restaurants are limited per address.

**Risks, with what to do**

| Risk | Recommendation |
|---|---|
| The repository was public until 31 Dec 2026: whoever copied it has the code and the demo logins (no password or key of the real server was ever in it) | It is private now; look at GitHub › Settings › Visibility after every change there. The demo logins open sample data only |
| The APK is signed with the public Android debug key. Anyone could build an "update" with the same signature | Create a private release keystore, keep it safe (losing it means every phone must uninstall and reinstall), and sign every release with it. The switch itself needs one uninstall on every phone |
| CORS allows every origin (`app.use(cors())`) | Restrict it to the demo's address; the Android app does not need CORS |
| The sign-in token travels in the WebSocket address (`/ws?token=`) and can appear in proxy logs | Send it in the first message instead, or use a short-lived ticket |
| No rate limiting except sign-in and PIN | Add a per-IP and per-user limit on REST |
| No automated backups or restore drill | Nightly `pg_dump` to private storage, and a tested restore |
| Wrong-try counters reset on restart | Keep them in the database or Redis (see section 12) |
| `SETUP_CODE` is still in Render after set-up (harmless: the server refuses set-up once a restaurant exists) | Remove it from Render once the client has set up, as tidiness |
| Dependencies age | `npm audit` and Expo SDK upgrades on a schedule |

---

## 14. What to do next: must, should, could

**Must, before a restaurant depends on POTKO**
1. Paid Render plan for `potko-server`; switch keep-awake off.
2. Automated daily backups and one tested restore.
3. Uptime monitoring with alerts, and error tracking on the server (for example Sentry).
4. A private release keystore for the APK.
5. Decide the repository's visibility.
6. An accountant checks the GST bill (rate, GSTIN, what is printed).
7. Fill in the support contact in the client guide.
8. Install the current APK on every phone.

**Should, next versions**
1. **Offline ordering**: queue orders on the device and send them when the connection is back (the server's
   duplicate-action protection already makes retries safe).
2. **Printing**: kitchen tickets per kitchen and bills on thermal printers (ESC/POS over network or Bluetooth).
3. **Push notifications** (Firebase) for ready dishes, bill requests and approvals when the app is in the background.
4. **Over-the-air updates** (EAS Update) so JavaScript-only changes do not need a new APK; Play Store internal testing.
5. **Payment gateway**: dynamic UPI QR with automatic confirmation (Razorpay or similar).
6. **App tests**: component tests and an end-to-end smoke test; put the release check scripts in the repository.
7. Close Table refinements: reopen onto joined tables and split parts (see 8.7).
8. Pictures in object storage when the database grows.

**Could, later**
- Hindi and Punjabi screens; reservations; inventory and stock; customer records and loyalty; iOS; per-country tax
  and currency; pre-aggregated reports and exports for accounting.

---

## 15. Decisions to keep

These came from the owner and the client and override the original specification. Do not undo them without the owner.

**Waiters and tables**
- Tap a table to open it (a free table: guests, then the menu; a busy one: its order with Add Items). Hold a table
  for its operations only (Split, Merge, Transfer; Separate and Close when they apply). Same for waiter and manager.
- After Send to Kitchen the waiter returns to the New Order page.
- A split keeps the seated party together on the first part; only free seats make further parts.
- Transfer works at any time, not only after payment.
- Guests are counted when seating a table.
- **Payment permission has three levels.** "Close table only" waiters never see an amount and get only Add Items or
  Close Table; the manager makes the bill and can reopen a closed table while it is still free (2.0.3).
- Floors are hidden unless a restaurant already has more than one; set-up is "Add Dining Area" only.

**Kitchen**
- Accept first: New orders (Deny or Accept) → Preparing (Start preparing, tick ready) → Done, all on the board.
- Kitchens (More › Kitchens) is the one place to assign dishes and chefs to a kitchen. The screens say **kitchen**,
  never "terminal" (except the import file's "Kitchen Terminals" column).

**Menu and staff**
- The import format is the client's own template (Item ID, Category ID, `Name:Price|…` lists).
- Item and Category IDs are 1 to 12 letters, digits, hyphens or underscores; a deleted dish frees its Item ID.
- Staff sign in with a **Staff ID**. Managers see and manage only roles below them.
- Add Item and Add Category ask first: Add Manually or Import from File.

**Design**
- The Figma "finals" section is the design. Colours are fixed (no colour picker); appearance means theme, text
  size and density in Settings.
- One word for one thing; long names wrap instead of being cut; item counts are quantities; every on/off switch
  asks first; no Edit buttons in headers; one step row in multi-step forms; chip rows never stretch.
- **[2.1]** The design canvas "POTKO Restaurant POS" (Saffron × Graphite) replaces the Figma section as the design to
  follow: boards are copied exactly, their movement included, and what the app can do beyond them is kept and drawn in
  the same style ([section 21](#21-the-redesign-branch-redesign-21)).
- **[2.1]** In the kitchen a tap accepts, a slide accepts and starts; Start preparing is a tap, never a slider.
- **[2.1]** The rebuilt kitchen TV stays, and whatever the canvas shows is built (31 Dec 2026).

**Security and money**
- Approvals use the 4-digit Manager PIN only. Prices and tax come from the server; paid bills never change.

---

## 16. Engineering conventions

- **Server first.** Put every rule in the server and test it there; the app only reflects it.
- **Money** only through `bill.js`; store snapshots on order lines; never recompute an old bill from today's menu.
- **Statuses** of orders come from their dishes; do not set them by hand.
- **Migrations**: a new numbered file for every database change; never edit one that has run anywhere. Keep them
  additive where possible, so a rollback of the code still works.
- **What a screen receives** is decided in `scope.js`, never by hiding things in the app alone.
- **Theme**: colours, radii and font sizes only from `app/src/theme/tokens.js` via `useTheme()`.
- **Expo**: install packages with `npx expo install`; never edit `app/android` (generated); check the Expo
  SDK 57 documentation rather than memory (see `app/AGENTS.md`).
- **Words on screen**: short, plain, and the same word everywhere for the same thing.
- **Commits** describe the change in plain words; version tags `vX.Y.Z`; the CHANGELOG is written for the owner.
- **Release** server and app together, after the tests pass, and update the client guide.

---

## 17. Open items and pending decisions

| Item | Owner | State |
|---|---|---|
| Hosting plan (free with keep-awake, or Render Starter) | Owner | Free plan with keep-awake (option B) chosen on 22 Oct; Starter recommended before real dependence |
| Repository visibility | Owner | Private (again since 31 Dec 2026) |
| One app for many restaurants (section 19) | Owner decides, developer builds | **[2.1]** Built on the branch and shown on the demo: signing up, the set-up, restaurant codes (8.2). Not built: a one-time code to verify owners, the owner's panel, row-level security, export and deletion of one restaurant |
| **[2.1]** Who may set up a restaurant on the real server (`SIGNUP`) | Owner | Not set, so closed after the first. To decide together with how owners are verified (19.7) |
| Release keystore | Developer | Not created; APKs use the debug key |
| Backups and monitoring | Developer | None yet |
| Support contact in the client guide | Owner | Empty |
| Accountant check of the GST bill | Owner / client | Not done |
| Installing 2.0.3 on the client's phones | Client | To do |
| Reopen onto joined tables and split parts | Developer | Not built (8.7) |
| **[2.1]** Two rules changed with their tests: whoever takes payments may print an unpaid bill (8.6); after a split the seated party keeps **at least** its seats (8.3) | Owner | Confirmed on 31 Dec 2026 |
| **[2.1]** Releasing the redesign to the restaurant | Owner decides after trying the demo | Steps in [section 21.7](#217-releasing-it) |
| **[2.1]** A phone number or email for the landing page | Owner | Later, the owner's wish (31 Dec 2026) |
| Offline mode, printers, push, payment gateway, languages | Owner to prioritise | Not built |

---

## 18. Glossary

| Term | Meaning |
|---|---|
| KOT | Kitchen order ticket: the list of dishes one kitchen must cook for one send |
| Kitchen (terminal) | A kitchen station with its own board (Main Kitchen, Tandoor). "Terminal" is the database word |
| Dining area / floor | Groups of tables (Main Hall, Garden). Floors group dining areas |
| Split / merge / join / transfer | Divide a table by seats / put parts back together / push whole tables together for one party / move a party to another table |
| Bill requested / at the counter | The waiter asked for the bill; it waits in Payments for whoever takes payments |
| Close Table (handover) | A "Close table only" waiter finishes the table: bill to the counter, table free, order locked (2.0.3) |
| Reopen | A manager puts a closed table's order back on its table (2.0.3) |
| Void / cancel | Taking off a dish that was served / that the kitchen already started (both need a manager) |
| Staff ID | The sign-in name of a person (for example W-104) |
| Setup code | The one-time code the client types to create their restaurant on an empty server (**[2.1]** with `SIGNUP=code`, for every new restaurant) |
| Practice | **[2.1]** The time before a new restaurant opens. Everything works; its orders are deleted when it opens |
| Approval PIN | A manager's or admin's 4-digit code for approvals |
| Business day | The restaurant's day for reports, starting at `day_start` |
| Keep-awake | The free-plan workaround that keeps the server from sleeping during opening hours |
| Multi-tenant | One server and one database serving many restaurants, each seeing only its own data (section 19) |
| Restaurant code | **[2.1]** Six digits per restaurant that a person types once on a new phone. A link or QR code brings it along |

---

## 19. Plan: one app for many restaurants (agreed direction, 23 Oct 2026)

Recorded from the owner's discussion on 23 October 2026. **State on 31 December 2026:** on the branch `redesign-2.1`, items 1 and 2
of 19.5 are built and shown on the demo, without the one-time code for owners ([section 8.2](#82-first-run-set-up-and-new-restaurants)).
The rest is still a plan.

### 19.1 The goal, in the owner's words
"One app, multiple users", like any store app (Instagram, Clash of Clans): one POTKO app, one server, and **any
restaurant can sign itself up** and set up its own menu, tables, staff and rules, never seeing another restaurant.

### 19.2 Options considered

| | A. One shared server (multi-tenant) | B. A server and database per restaurant | C. Mix |
|---|---|---|---|
| Hosting cost | About $7–25 a month in total | About $7 a month per restaurant, plus a database each | Shared, plus a few separate |
| Updates | Once for everyone | Once per restaurant | Mostly once |
| One outage | Stops every restaurant | Stops one | Mostly everyone |
| Data separation | By code (and row-level security, planned) | Complete | Complete for the separate ones |
| Self sign-up like a store app | Yes | No (each one is set up by hand) | Yes |

**Chosen direction: A.** B only later, for a chain that pays for its own isolated server (that is C). The same APK
works with every option: its first screen has a Server setting.

### 19.3 Why A fits what is already built
- Every table carries `restaurant_id`; every query is filtered by the signed-in person's restaurant; live updates
  (`toEach(restaurantId, …)`) reach only that restaurant's phones.
- Everything a restaurant sets up is already per restaurant: menu and import, dining areas and tables, kitchens and
  chefs, staff and permissions, taxes and service charge, payment levels, approval PIN, reports, audit log.
- Capacity is not the limit: about 50 complete orders a minute measured on the free plan's 0.1 CPU (section 12),
  while one busy restaurant peaks at one or two new orders a minute.

### 19.4 What stops A today (the limitations)

| Limitation | Where |
|---|---|
| (**[2.1]** solved) Staff IDs are unique on the whole server: two restaurants cannot both have `W-101` | `users_login_id_key` on `lower(login_id)`; sign-in looks a person up by ID alone (`server/src/routes/auth.js`) |
| (**[2.1]** solved) The app's set-up creates only the first restaurant; more need a developer to run `npm run restaurant:add` | `POST /auth/setup` refuses once a restaurant exists |
| No owner panel to see, suspend or count restaurants | — |
| Separation is enforced by code only; one query without the restaurant filter could leak data | No row-level security in PostgreSQL |
| Backups and restore cover the whole database; no per-restaurant export or account deletion | — |
| Free plan: the server sleeps, 0.1 CPU, keep-awake has one set of opening hours for everyone, no backups | Section 12, 8.13 |
| APKs are sent by hand and signed with the debug key; not on the Play Store | Section 9.6 |

### 19.5 The plan

**Version 2.1: many restaurants on the current server**
1. **Create your restaurant** in the app for anyone: owner's name, phone or email verified with a one-time code,
   restaurant name, password and PIN. It replaces the single `SETUP_CODE` set-up; the existing restaurant stays as it is.
   Sign-ups are rate-limited. **[2.1] Built, except the one-time code.**
2. **Restaurant code at staff sign-in** (for example `POTKO-4821`, shown to the admin in Settings). Staff type it
   once; the phone remembers it. The unique index becomes `(restaurant_id, lower(login_id))`. The current client gets
   a code in a migration; their Staff IDs keep working. **[2.1] Built**, with six digits instead of `POTKO-4821`: a phone shows its
   number pad for them.
3. **Platform owner panel** for the POTKO owner (a separate role above restaurant admins): list of restaurants,
   sign-up date, last activity, order counts, suspend and resume.
4. **Row-level security** in PostgreSQL: each request sets the current restaurant, and the database refuses rows of
   any other, as a safety net under the existing filters. Tests prove that restaurant A cannot read restaurant B.

**Before announcing it publicly**
5. Per-restaurant export (Excel/JSON) and account deletion (the Play Store requires deletion).
6. Paid server, daily backups with one tested restore, uptime monitoring and error tracking.
7. Play Store release: private signing key, privacy policy, store listing; over-the-air updates for JavaScript changes.

**Later:** subscriptions and billing (trial, plans), usage limits per plan, pictures in object storage, more than one
server process (section 12), languages, printers, offline mode.

### 19.6 Is a paid server needed?
- **To build and test 2.1: no.** It is built and tested on the laptop and the free demo.
- **Before real restaurants depend on it: yes.** Render Starter (about $7 a month, 0.5 CPU, never sleeps) is the
  minimum; then keep-awake is switched off. Neon's free database (1 GB, about 190,000 orders) is enough at first;
  move to its paid plan for longer restore history and an always-on database when several restaurants run daily.

### 19.7 Who does what

| Who | What |
|---|---|
| Owner | Choose phone OTP (needs an SMS provider and DLT registration in India, paid per message) or email OTP (free) for owner verification; pay for Render Starter; create the Google Play developer account; write or approve the privacy policy and support contact; decide pricing for restaurants; say "go" for 2.1 |
| Current client | Install 2.0.3 on every phone; keep using Staff IDs as today; after 2.1, staff enter their restaurant code once; have an accountant check the GST bill |
| Developer | Build 2.1 (items 1–4) server first with tests; migrate the current client without disturbing their data; then items 5–7 |
| Pending from 23 Oct | Push commit `31c64d7` (the auto-mode check blocked the push; the owner runs `git push origin main`); the emulator install-over test of the 2.0.3 APK was paused by the owner |

### 19.8 Every limitation and its solution

Effort is a rough estimate for one developer working with Claude Code.

| # | Limitation | Solution | Needs from owner / client | Effort |
|---|---|---|---|---|
| 1 | Free server sleeps, 0.1 CPU | Render Starter; switch keep-awake off; disable the wake workflow | Owner pays about $7 a month | 1 hour |
| 2 | No backups | Neon's restore history on its paid plan, plus a nightly `pg_dump` to private storage; test one restore | Owner approves the cost and the storage | 1–2 days |
| 3 | No monitoring | Uptime check with alerts (for example UptimeRobot) and error tracking (Sentry); both have free tiers | Owner's email or phone for alerts | 1 day |
| 4 | APK signed with the shared debug key | A private release keystore, stored safely with a backup. **Changing the key means every phone uninstalls POTKO once** (Android refuses an update with a different signature), so do it together with the Play Store move | Owner keeps the key backup | Half a day |
| 5 | APKs installed by hand | Play Store (internal testing first, then public); over-the-air updates (EAS Update) for JavaScript-only changes | Owner: Google Play developer account (one-time fee), privacy policy, store texts | 2–4 days |
| 6 | Old app versions keep running after a server update (2.0.3's ₹0 bill on an old APK) | The server states a minimum app version; an older app shows "Please update" instead of wrong screens | — | 1 day |
| 7 | Not proven on a real full day | A supervised pilot day at the client with the developer on call, then fix what it finds | Client picks a day | 1 day + fixes |
| 8 | No offline ordering | Queue actions on the phone while offline and send them when back; the server already ignores repeats (action ids). Show "Offline, N waiting" | — | 2–3 weeks |
| 9 | No printing | Thermal printers (ESC/POS) over Wi-Fi or Bluetooth: one per kitchen for tickets, one for bills | Client names the printer models | 1–2 weeks |
| 10 | No payment gateway or UPI QR | Razorpay (or similar) dynamic UPI QR on the bill; its webhook marks the bill paid by itself | Restaurant's Razorpay account with KYC | 1–2 weeks |
| 11 | No Swiggy / Zomato | Their partner integrations need approval; a paid aggregator middleware (for example UrbanPiper) is the usual route | Owner decides if it is worth the fees | 3–4 weeks |
| 12 | No push notifications | Firebase Cloud Messaging with `expo-notifications`: ready dishes, bill requests, approvals | Owner: Firebase project | 1 week |
| 13 | English only | Move screen texts to translation files; add Hindi and Punjabi | Someone checks the translations | 1–2 weeks |
| 14 | No iOS app | The same code builds for iOS (EAS cloud build, no Mac needed) | Owner: Apple developer account (yearly fee) | 1–2 weeks |
| 15 | Reopen does not cover joined tables or split parts (8.7) | Extend `order.reopen` to rebuild the join or split, with tests | — | 2–3 days |
| 16 | Staff IDs unique on the whole server | Restaurant code at staff sign-in (19.5 item 2) | — | **[2.1]** Built |
| 17 | Only the first restaurant can sign up | Create your restaurant with OTP (19.5 item 1) | Owner: phone or email OTP choice | **[2.1]** Built, without the OTP |
| 18 | No owner panel | Platform owner role and panel (19.5 item 3) | — | Part of 2.1 |
| 19 | Separation by code only | PostgreSQL row-level security (19.5 item 4) | — | Part of 2.1 |
| 20 | No per-restaurant export or deletion | Export file and account deletion (19.5 item 5) | — | 3–4 days |
| 21 | One opening-hours window for keep-awake | Goes away with item 1 (a paid server never sleeps) | — | — |
| 22 | One server process only | Redis for the live updates and the in-memory state (section 12) | Owner pays for Redis when needed | 1–2 weeks, only at tens of restaurants |

**Suggested order:** 1–3 and 6 now (cheap, protect the current client); 2.1 (16–19); then 4–5 together with 20 for
the public launch; then 7, 9 and 10, which restaurants feel most; then the rest by demand.

---

## 20. Launch scope and timeline (agreed 24 Oct 2026)

Recorded from the owner's answers on 23–24 October 2026. **State on 31 December 2026:** of 20.2, creating a restaurant (without
the OTP), restaurant codes and the UPI QR with the amount are built on the branch `redesign-2.1`. The rest is not.

### 20.1 The target
- **Customers first:** full-service restaurants and cafés.
- **Public launch:** in about three months, around **22 January 2027**.
- **Pilot:** the current client uses POTKO **free, in exchange for a testimonial**, starting now.

Everything in 19.8 adds up to roughly 5–6 months of work, so the launch takes about half of it: what restaurants and
cafés cannot work without.

### 20.2 In scope for the launch

| Item | Why | 19.8 # |
|---|---|---|
| Paid server, backups, monitoring, minimum app version ("Please update") | Paying customers cannot lose orders or data | 1, 2, 3, 6 |
| **2.1: many restaurants** (Create your restaurant with OTP, restaurant code, owner panel, row-level security) | Without it POTKO cannot be sold beyond one client | 16–19 |
| Per-restaurant export and account deletion | Required by the Play Store; owners ask for it | 20 |
| **Printing**: kitchen tickets per kitchen and bills on thermal printers | Indian restaurants expect a printed KOT and bill; the most likely objection in a demo | 9 |
| **UPI QR on the bill**: first the restaurant's own static QR with a "Paid" tap; later Razorpay's dynamic QR that confirms by itself | Most café payments are UPI | 10 |
| **Café quick mode**: counter order, pay first, token number | Cafés do not seat tables; takeaway orders exist but the counter flow must be fast | new |
| Play Store release with a private signing key and a privacy policy | How restaurants install it | 4, 5 |
| Pilot day at the client, then fixes | Proof, and the testimonial | 7 |

**Stretch, if time allows:** basic offline ordering (queue and resend), because restaurant Wi-Fi drops (19.8 #8).

**Out of the launch:** Swiggy / Zomato, iOS, Hindi and Punjabi, push notifications, Redis and more server processes,
reopen onto joined or split tables.

### 20.3 Timeline (13 weeks)

| Weeks | Until about | Work |
|---|---|---|
| 1–2 | 6 Nov 2026 | Paid server, backups, monitoring, minimum app version. **Pilot day at the client** and its fixes |
| 3–6 | 4 Dec 2026 | Version 2.1 (many restaurants), export and deletion |
| 7–9 | 25 Dec 2026 | Printing, UPI QR, café quick mode |
| 10–11 | 8 Jan 2027 | Play Store closed testing, release key, offline ordering (stretch) |
| 12–13 | 22 Jan 2027 | Beta with 3–5 restaurants, fixes, **launch** |

The pilot day comes first on purpose: problems found in a real restaurant are cheapest to fix before 2.1 changes
sign-in and the database.

### 20.4 The pilot client (free, for a testimonial)
Agree a short written deal now:
- **The client gets:** POTKO free for an agreed period (for example 6 months) and priority fixes.
- **The owner gets:** a written and a video testimonial, permission to use the restaurant's name and photos, a
  15-minute feedback call every two weeks, and one introduction to another restaurant owner.

Measure before and after, so the testimonial has numbers: orders a day, time from order to kitchen, billing mistakes
and voids, cash mismatch at day end.

### 20.5 Decisions still needed from the owner

| Decision | Needed by |
|---|---|
| Do the client and target cafés use thermal printers, and which models (or the developer picks a common one) | Week 6 |
| UPI: static QR first and Razorpay later — confirm | Week 6 |
| 3–5 restaurants for the January beta | Week 10 |
| Phone OTP or email OTP for owners (19.7) | Week 3 |
| Pay for Render Starter | Week 1 |
| Google Play developer account, privacy policy, support contact | Week 9 |
| The written pilot deal with the client | Week 1 |
| Pricing for restaurants after the launch | Week 12 |

---

## 21. The redesign (branch `redesign-2.1`)

### 21.1 What it is and where it stands
The owner's design canvas "POTKO Restaurant POS" (look: *Saffron × Graphite*; its boards are kept as files in
`spec/pos-design/boards/` on the laptop) built into the app: every page redrawn, and pages of their own for a waiter's
tablet, for the office on a desktop and for the TV in the kitchen. Every function of 2.0.3 is still there.

- It is **not released**. The restaurant's server and phones run 2.0.3 from `main`.
- The public demo (branch `demo`) shows it, as far as it has been pushed there.
- About 400 files differ from `main`. Four database migrations (008–011) and one new native package
  (`react-native-svg`), so an APK needs a full build after `expo prebuild`.
- The number is given at the release. (Section 20 also calls the many-restaurants version "2.1".)

### 21.2 Which page a person gets
One route, up to three drawings. The route file asks which it is and draws that one; rules, data and server calls are
shared through hooks, so a rule is written once.

| Width | Who | Where the page is drawn |
|---|---|---|
| Phone | Everybody | `app/app/…` and the shared screens in `app/src/screens/` |
| Tablet: at least 768 wide and 560 high | Waiter | `app/src/screens/tab/` (`useTablet()` says `wide` or `tall`) |
| Desktop: at least 1180 wide | Manager, admin, cashier | `app/src/screens/desk/` (`useDesk()` says true) |
| Kitchen TV | Chef (`/display`), office (`/more/kitchens/screen`) | `components/KitchenDisplay.js` |

```js
export default function OrdersRoute() {
  return useDesk() ? <DeskOrders /> : <PhoneOrders />;
}
```

The pages before signing in and the set-up of a new restaurant are drawn once for every width: centred, and in two columns
where there is room (`useWide()` in `components/SetupPage.js`).

The shared parts know where they are: on a desktop `Screen` leaves out the phone's header, `AppHeader` gives way to the
sidebar's bar, and a `BottomSheet` becomes a dialog in the middle. A chef and a manager on a tablet get the phone's pages
with more room and a rail of tabs at the left; the design has no boards of their own for them.

### 21.3 Shared parts to know before writing a new one

| Need | Use |
|---|---|
| The rules of a page, whatever its size | `lib/useBill` (a bill to money), `useSendOrder`, `useEstimate`, `useDetails` (takeaway, car, delivery), `useWaiterFloor`, `useWaiterOrders`, `useWaiterBills`, `useWaiterMenu`, `useReadyQueue`, `useMenuImport`, `useApprovals` |
| A new rule (a sum, a word, what a state means) | A file in `src/lib` without JSX, so that `npm test` in `app/` can check it ([section 10](#10-testing-and-quality)) |
| Words for a bill's or an area's state | `lib/billState.js`, `lib/places.js` |
| Tables joined for one party, drawn as one | `components/BigTable.js`; how large it is and where it stands are sums in `lib/bigTable.js` |
| Splitting a table by seats | `lib/useSplit.js` with the rule in `lib/splitSeats.js`; drawn by `screens/SplitTable.js`, on a waiter's tablet by `screens/tab/SplitDialog.js` |
| All, Free, Occupied, Ready over a floor plan | `lib/floorFilter.js`, `components/FloorFilter.js` |
| Rows put in order by dragging | `components/DragList.js`. `onReorder` returns its promise: the rows stay as they were dropped until it is done |
| The address of a page, for something drawn in it | `useOwnPathname()` from `lib/shown.js`. `usePathname()` is the address in front, for the bars around the pages |
| Moving, joining, cutting tables, with Undo | `lib/tableMoves.js` + `store/floorNote.js`; the floor as people see it (split, joined) is `lib/units.js` |
| The foot of a page that changes tables | `components/MoveFoot.js` (`MoveFoot`, `MovePage`) |
| Taking a dish off; a small button under a dish | `components/TakeOff.js` (`useTakeOff`), `components/LineAct.js` |
| Which tables are shown | `components/TableFilters.js`: areas, kinds, least seats, waiters. `NO_FILTER`, `narrows()`, `filterCount()`; `areaIds: null` means every area and also what has no table |
| A message | `toast()` for what this person did, with Undo if there is one; `news()` for what somebody else did (it never pushes an Undo away) |
| A page | `Screen`: `narrow`, `fixed`, `near` (desktop: the buttons follow right under a short page) |
| A navigator with pages in it (`_layout.js`) | `screenLayout={whileShown}` from `lib/shown.js`: live data and clocks rest in pages that are not in front, and a browser's Tab key and screen readers pass them by. What must come at any time (sounds, badges, messages) belongs in the layout, which is always awake. `Tabs` also take `backBehavior` from `lib/tabBar.js`: in a browser, Back then leads to the page seen before, whichever section it was in |
| A panel that scrolls on its own and has fields | `FieldScroll`, never a bare `ScrollView`: it keeps the field being typed in above the keyboard and lets a tap through. (`Screen` and `BottomSheet` do this themselves) |
| A sheet or dialog | `BottomSheet`: `sunk` (grey ground for cards), `wide`, `divided`. A field typed in a sheet is a `SheetField` |
| A desktop page | `components/Desk.js` (`Panel`, `DeskTable`, `DropList`, `Groove`, `FoldHandle`, `TextToggle`, `NoMatch`), `DeskForm.js` (long forms: Save, Revert, asks before leaving), `DeskCharts.js` |
| Movement | `theme/motion.js` only: `Press`, `Enter`, `Pulse`, `Ring`, `Turn`, and `glide()` for anything moved by hand. All of them stop when the device asks for less motion |
| A number pad that can also be typed | `lib/useNumberKeys.js` |
| A QR code | `lib/qr.js` (no package) |

**Colours that catch people out** (`theme/tokens.js`, three themes): `line` is a divider, never the ground under words
(use `track`); `onPrimary` is **black** in high contrast, so words on green, red or graphite use `onSolid`, `onError`, `onInk`; `ink`
is **white** in the dark theme, so a shade uses `head` or `scrim`; `t.lift` carries a border of its own, so a chosen ring comes after it.

### 21.4 The kitchen TV
"Mark 3" of the canvas, a 1920 × 1080 screen read from across the kitchen and not touched while cooking. It replaces the
earlier dark display.

- **Cooking:** tickets oldest first, packed into columns without holes; the header turns amber and red by the kitchen's
  own times. More than 5 dishes make a ticket two columns wide, more than 10 give it a second part. When there are more
  tickets than fit, all are drawn smaller (90%, then 80%); what still does not fit is counted. How tickets are cut up and
  packed is `lib/kitchenWall.js`, a file of plain sums; `components/KitchenDisplay.js` only draws.
- **To cook** adds up every dish still to make. **Just done** keeps the last 10 minutes, with **Recall** for a ticket marked
  ready by mistake. **Up next** shows what is sent but not started, and the sold-out dishes stand at the foot.
- **A television shows the design at its real size.** An Android one reports 960 × 540 whatever it has, so there the page is laid out at
  1920 × 1080 and made smaller as one piece. The device says that it is a TV, a browser says so in its name (`isTelevision`).
- **Any other small screen** (a tablet, a window, a box that does not say it is a TV) gets the design's proportions, but at least 72% of
  its size and no letter below 11, so words need more room than the scale says. `lib/kitchenWall.js` decides from the real sizes: a long
  name gets smaller letters, then a second line; the counters in the top bar show the kitchens' three letters when the names do not fit.
- A chef's TV shows their kitchens and can recall. Opened from the office it only shows: one kitchen
  (`more/kitchens/screen?id=…`), or all of them without an id.
- In the app it fills the whole screen (no status bar) and keeps it on while the page is open. In a browser it asks for the
  same (a wake lock). A TV with its own power saving still needs that switched off.

### 21.5 Keeping to the design
- Compared with the canvas on 31 December 2026 (its state of 23 December, version `1797974146-e850`): every board is built, apart
  from what 21.6 lists. When the canvas changes, save the new boards beside the old ones, measure both
  (`.tools/board-measure.js`) and build the differences (`.tools/design/measure-diff.js` lists them).
- The boards are the specification, their movement and hover included. `.tools/board-words.js` lists every word on the
  boards that the code lacks, `.tools/board-motion.js` every movement.
- Where the owner decided otherwise later (section 15), the owner wins.
- Three themes and three text sizes are part of every page. Light and dark keep the design's own orange, whose small words
  are below the usual 4.5 : 1 contrast; the high contrast theme is the one that was measured to pass on every page.

### 21.6 What the boards show that does not exist
Left out, because the server has no such data. Each is a feature to decide on, not a drawing that was forgotten:

- **Payments:** a discount on one dish, changing a dish's price on a bill, "Complimentary" (a free meal is a 100%
  discount a manager approves), the card machine's own status, automatic UPI confirmation.
- **Staff:** on break, shifts and rosters, captain and delivery roles, sign-in with a PIN, employee ID and joining date
  beside the Staff ID.
- **Kitchens:** opening hours, capacity, a kitchen lead, copies per ticket, whether printers and screens are online.
- **Menu:** timings, days, short names and icons of categories; tags, preparation time, order types, egg, packing charge and
  "back in stock at" of dishes.
- **Orders:** online orders (Zomato, Swiggy), courses, several unsent orders at once, parking bays for in-car orders.
- **More than one branch** (that is section 19).

### 21.7 Releasing it
1. The owner tries the demo and says yes, also to the two changed rules in [section 17](#17-open-items-and-pending-decisions).
2. Take a backup of the online database (9.9) and restore it into a local PostgreSQL. Start the branch's server against
   that copy: migrations 008–011 must run, and old orders and reports must open. (With the sample restaurant this was
   rehearsed on 26 Dec 2026, and again on 31 Dec with migration 011, both ways: 2.0.3 ran half a day, the new server took over its database, everybody stayed signed
   in and every order begun before was finished; then 2.0.3 ran again on the upgraded database. `server/test/upgrade.test.js`
   keeps the first half; the whole rehearsal is `.tools/upgrade/rehearse.js` on the laptop.)
3. Try the new app by hand on a real phone and a real tablet: the keyboard in every form, printing a bill, a night's work.
4. Follow the release checklist (9.4) with a new version number and `versionCode`. `expo prebuild` is needed (new native
   package).
5. Install the new APK on every phone soon after, best the same day. A phone that still has 2.0.3 keeps working: every page
   of its app was opened on the new server on 26 Dec 2026 (in a browser, from the same code), and every address and action it
   uses is still there. It just does not know what is new, nor the words for new entries of the audit log.
6. Leave `SIGNUP` unset. Then nothing about signing in changes for the restaurant: nobody is asked for a code, no set-up appears,
   and its orders can never be cleared as practice.
7. If something is wrong, roll the server back to 2.0.3 (its code runs on the upgraded database) and reinstall the 2.0.3
   APK; Android asks to uninstall the newer one first.

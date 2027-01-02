# Life System (phone app)

A Home Screen web app for food, training, weigh-ins, tasks, meal plan, groceries, bills, dates,
assets, money (bank CSV import, rules, budgets, net worth, shares, tax) and projects. All data stays on the phone
(IndexedDB), with a time stamp on every item so backups can be merged. Works offline.

Files
- index.html, app.css, app.js, db.js: the app and its core screens
- more.js: meal plan, groceries, bills, dates, assets, money and projects (loads after app.js)
- body.js: the Body page (weight graph, body fat from neck and navel tape, waist)
- drive.js: Google Drive sync through the Apps Script in drive/Code.gs (Sync button in the bottom bar)
- recipes.js: Recipes (list, favourites, recipe page, new and edit recipe) and recipe blocks from Claude
- scan.js: barcode scanner (camera, saved foods first, then Open Food Facts by barcode number only)
- minerals.js and minerals-pack.js: the Fill in minerals button in Goals and data, with estimated iron, calcium, potassium and magnesium per 100 g for the foods that came from LS Data
- vendor/zxing.min.js: ZXing barcode reader (Apache 2.0, licence in vendor/zxing-LICENSE.txt), used where the phone has no built-in detector
- sw.js: offline support. Change VERSION in sw.js whenever the app files change.
- manifest.webmanifest, icons/: Home Screen name and icons
- CLAUDE-FORMAT.md: the block format for More > Add from Claude

Hosting: any static web host over https. All paths are relative, so it works on GitHub Pages
(https://USER.github.io/REPO/) or on your own domain. Moving to a new web address starts with
empty storage: save a backup on the old address and use Restore or merge on the new one.

Two-way sync: the pc folder (Setup.cmd) installs a receiver that keeps a merged master copy
(Documents\Life System Backups\life-master.json). Newer time stamp wins for each item.
- Phone: Save backup > PC page (http://PC-ADDRESS:8765) > Send and get merged copy > Restore or merge.
- PC: open the app in Chrome or Edge, More > Body and data > Sync on this PC, enter the sync code.
  It syncs by itself each time the app opens on the PC.

Board check-in from the PC: pc/LifeBoard.ps1 updates a project on the Projects board through the Drive sync
(next step, blockers, stage, last check-in, hours on the day plan, items waiting on you). Run LifeBoard-Setup.cmd once.
A finished workout marks today's gym block done on the day plan, or adds one under the project Health.

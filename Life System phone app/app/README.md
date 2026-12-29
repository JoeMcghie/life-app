# Life System (phone app)

A Home Screen web app for food, training, weigh-ins and tasks. All data stays on the phone
(IndexedDB), with a time stamp on every item so backups can be merged. Works offline.

Files
- index.html, app.css, app.js, db.js: the app
- sw.js: offline support. Change VERSION in sw.js whenever the app files change.
- manifest.webmanifest, icons/: Home Screen name and icons
- CLAUDE-FORMAT.md: the block format for More > Add from Claude

Hosting: any static web host over https. All paths are relative, so it works on GitHub Pages
(https://USER.github.io/REPO/) or on your own domain. Moving to a new web address starts with
empty storage: save a backup on the old address and use Restore or merge on the new one.

PC backups: see the pc folder (Setup.cmd).

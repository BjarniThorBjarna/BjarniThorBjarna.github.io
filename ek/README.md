# EK

Verkja- og svefndagbók. Plain HTML, CSS and JavaScript: no build step and no server.

- All entries are stored in the phone's browser (localStorage, key `ek.data`). Nothing is sent anywhere unless the user shares the log.
- Publish: put these files in a folder or repository served by GitHub Pages. All paths are relative, so any address works.
- Install on Android: open the address in Chrome, open the menu, choose "Add to home screen", then "Install".
- After changing any file, raise `ek-v1` in `sw.js` so phones pick up the new version.
- Font: Schibsted Grotesk, SIL Open Font License (`font-LICENSE.txt`).

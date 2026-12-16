# Inglenook Sidings

A 3D take on the classic *Inglenook Sidings* shunting puzzle, in a single self-contained HTML file. Drive a little tank engine, couple and uncouple wagons, and set the points to make up a train in the right order in as few moves as possible.

**Play:** https://brainwagon.github.io/inglenook-claude/

Every model, texture and sound is generated in code; the page loads only three.js and Google Fonts from a CDN. A built-in solver maps all 356,160 yard layouts to set par, grade difficulty and give hints.

## Building

The game is split across `src/`; `build.py` inlines it into `inglenook.html` and `index.html`:

```sh
python3 build.py
python3 -m http.server 8765   # then open http://localhost:8765/
```

Serve it over HTTP rather than opening the file directly, because it uses ES module imports.

`test/solver_test.js` checks the solver (`node test/solver_test.js`).

Built with Claude Code; see [COSTS.md](COSTS.md) for how long it took and what it cost.

# Contributing

New example machines and new parts are the most welcome contributions.

- No dependencies. You need Node.js 20 or newer and nothing else.
- `src/core/physics.js` is the physics. It uses only plain arithmetic, no `Math.sin`, so a machine behaves the same in every browser and in Node.
- `src/core/parts.js` has one function per part. A new part needs a ball coming in, something fun, and a ball going out.
- `src/core/prompt.js` is what every AI reads. If you add a part, explain it there too.
- `src/web` is the page. `npm run build` joins everything into `clatterrun.html` and refreshes `skills/clatterrun/SKILL.md`. Commit both.
- `npm test` runs every example five times, each with a slightly different push. All five have to work.

If a machine passes the test runs but gets stuck when you press Go, please open an issue with the recipe. That is the most useful bug report there is.

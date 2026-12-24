// Joins the source modules into one HTML file that works offline, and refreshes the agent skill.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GUIDE, EXAMPLE } from "../src/core/prompt.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const ORDER = ["breakfast", "birthday", "dragon", "tiny", "moon"];
const virtual = { "src/web/examples.js": `export const EXAMPLES = {${ORDER.filter((k) => fs.existsSync(path.join(root, `examples/${k}.json`))).map((k) => `${JSON.stringify(k)}: ${JSON.stringify(JSON.parse(read(`examples/${k}.json`)))}`).join(",\n")}};` };

// Every module becomes a function that returns its exports, so names never clash.
function bundle(entry) {
  const ids = new Map(), out = [];
  const visit = (file) => {
    if (ids.has(file)) return ids.get(file);
    const id = `m${ids.size}`; ids.set(file, id);
    const names = [];
    let code = (virtual[file] ?? read(file)).replace(/^import\s*\{([^}]*)\}\s*from\s*"([^"]+)";?[ \t]*$/gm, (_, list, from) =>
      `const {${list.replace(/\s+as\s+/g, ": ")}} = ${visit(path.posix.join(path.posix.dirname(file), from))};`);
    if (/^import /m.test(code)) throw new Error(`unsupported import in ${file}`);
    code = code.replace(/^export\s+(const|let|class|async function|function)\s+([\w$]+)/gm, (_, kind, name) => { names.push(name); return `${kind} ${name}`; });
    if (/^export\s+let /m.test(virtual[file] ?? read(file))) throw new Error(`"export let" would be frozen at its first value in ${file}`);
    if (/^export /m.test(code) || /^(const|let) [\w$]+ = [^;{(\n]*, [\w$]+ = /m.test(code.split("\n").filter((l) => names.some((n) => l.startsWith(`const ${n} =`))).join("\n"))) throw new Error(`unsupported export in ${file}`);
    out.push(`// ${file}\nconst ${id} = await (async () => {\n${code}\nreturn { ${names.join(", ")} };\n})();`);
    return id;
  };
  visit(entry);
  return out.join("\n");
}

const script = bundle("src/web/app.js").replace(/<\/script/gi, "<\\/script");
const html = read("src/web/index.html").replace("/*STYLE*/", () => read("src/web/style.css")).replace("/*SCRIPT*/", () => script);
const skill = `---
name: clatterrun
description: Make a chain-reaction machine (Rube Goldberg machine) that runs in the browser with real physics and ends in a message. Use when someone asks for a chain reaction, a Rube Goldberg or Heath Robinson machine, a domino run, a silly machine, or a playful animated birthday card, invitation, thank-you or announcement. Tests whether the machine really works before you hand it over.
license: MIT
---

# clatterrun

You describe the machine as a small JSON recipe. The clatterrun program builds it, runs the physics several times and says whether it works. Never write the animation yourself.

## Steps

1. Write the recipe to a file such as \`machine.json\`, following the guide below.
2. Run \`node <clatterrun folder>/bin/clatterrun.mjs make machine.json\`. The clatterrun folder is two levels above this file.
3. If it says where the machine stops, change the recipe and run it again until it works. Read the tips too: a machine that works in only 3 of 5 test runs is worth improving.
4. Give the user the HTML page. It opens in any browser, also without internet. They press Go.

## Recipe guide

${GUIDE}

## Example

\`\`\`json
${EXAMPLE}
\`\`\`
`;
const front = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>clatterrun: ask any AI for a chain-reaction machine</title>
<meta property="og:title" content="clatterrun: ask any AI for a chain-reaction machine">
<meta property="og:description" content="Press Go and see if it really works. Free, no account, works with any chatbot.">
<meta property="og:type" content="website">
<meta property="og:image" content="https://ravistakumar.github.io/clatterrun/docs/page.png">
<meta name="twitter:card" content="summary_large_image">
<script>location.replace("clatterrun.html" + location.hash)</script>
<a href="clatterrun.html">Open clatterrun</a>
</html>
`;
const files = { "clatterrun.html": html, "index.html": front, "skills/clatterrun/SKILL.md": skill };
let stale = 0;
for (const [f, body] of Object.entries(files)) {
  const old = fs.existsSync(path.join(root, f)) ? read(f) : null;
  if (process.argv.includes("--check")) { if (old !== body) { console.error(`${f} is out of date. Run: npm run build`); stale = 1; } }
  else { fs.writeFileSync(path.join(root, f), body); console.log(`${f}  ${(body.length / 1024).toFixed(0)} KB`); }
}
process.exitCode = stale;

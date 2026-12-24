#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { RecipeError } from "../src/core/recipe.js";
import { chatPrompt } from "../src/core/prompt.js";
import { saveMachine, version } from "../src/node.js";

const HELP = `clatterrun ${version}: ask any AI for a chain-reaction machine, then see if it really works

  clatterrun make machine.json           test a recipe and write a page that runs it
  clatterrun prompt "a birthday machine" print the text to paste into any chatbot
  clatterrun mcp                         run as an MCP server, for apps that support it

Options for make
  --out FOLDER   where to write the page (default: this folder)
  --json         print the result as JSON, for scripts and agents

Use "-" instead of a file name to read the recipe from standard input.
Exit codes: 0 the machine works, 1 the recipe needs changes, 2 wrong command.`;

function wrong(message) { console.error(`${message}\nRun "clatterrun help" to see what it can do.`); process.exit(2); }

const [command, ...rest] = process.argv.slice(2);
if (!command || ["help", "--help", "-h"].includes(command) || rest.includes("--help")) console.log(HELP);
else if (["--version", "-v", "version"].includes(command)) console.log(version);
else if (command === "prompt") console.log(chatPrompt(rest.join(" ")));
else if (command === "mcp") (await import("../src/mcp.js")).serve();
else if (command === "make") make(rest);
else wrong(`clatterrun has no command called "${command}".`);

function make(args) {
  const files = [];
  let json = false, folder = process.cwd();
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--json") json = true;
    else if (a === "--out") { if (!args[i + 1]) wrong("--out needs a folder."); folder = path.resolve(args[++i]); }
    else if (a.startsWith("--")) wrong(`make has no option called "${a}".`);
    else files.push(a);
  }
  if (files.length !== 1) wrong("make needs one recipe file, for example: clatterrun make machine.json");
  let text, result;
  try { text = fs.readFileSync(files[0] === "-" ? 0 : files[0], "utf8"); } catch (e) { wrong(e.code === "ENOENT" ? `There is no file called ${files[0]}.` : `Can't read ${files[0]}: ${e.message}`); }
  try { result = saveMachine(text, folder); } catch (e) {
    if (!(e instanceof RecipeError)) { if (["EACCES", "EPERM", "EEXIST", "ENOTDIR", "ENOSPC", "EROFS"].includes(e.code)) wrong(`Can't write to ${folder}: ${e.message}`); throw e; }
    result = { works: false, problems: e.problems, tips: [] };
  }
  if (json) console.log(JSON.stringify(result, null, 2));
  else if (!result.works) console.log(`Not working yet. Change the recipe and run this again:\n${result.problems.map((p) => `  - ${p}`).join("\n")}`);
  else {
    console.log(`${result.name} works: ${result.steps} steps in ${result.seconds} seconds. ${result.good} of ${result.runs} test runs made it to the end.`);
    if (result.tips.length) console.log(`Tips:\n${result.tips.map((t) => `  - ${t}`).join("\n")}`);
    console.log(`  Open this and press Go: ${result.html}`);
  }
  process.exitCode = result.works ? 0 : 1;
}

# clatterrun

**Ask any AI for a chain-reaction machine. Press Go and see if it really works.**

**[Open clatterrun](https://ravistakumar.github.io/clatterrun/)** on your phone or computer. Nothing to install, no account.

[![Oranges roll into a row of books. Then someone builds a machine by hand, with a ramp, dominoes and a windmill. The ball gets stuck, the page shows where, and one tap on Fix it for me makes it work. Next they ask their AI for a birthday machine and paste its answer, and a ball of yarn knocks over twelve cats on its way to the cake.](docs/film.gif)](docs/film.mp4)

<sub>54 seconds, no sound. [Sharper video](docs/film.mp4). The page is real, and the runs are shown faster than they happen. The chat is a mock-up, and its answer is [one of the examples](examples/birthday.json).</sub>

A birthday card where a ball of yarn knocks over twelve cats that play a tune, bounces over trampolines, and opens a gate to the cake. A wake-up call for Dad with flying pancakes. Describe it to ChatGPT, Claude, Gemini or any other chatbot, and clatterrun builds the machine and sets it off.

Nothing in it is a canned animation. Every domino has weight, every ball can miss. The AI only picks the parts and tells the story. clatterrun places the parts, runs real physics, and tries the machine five times with slightly different pushes. If it gets stuck, it says where and why, in a message you can paste back to your AI.

## Make one

1. [Open clatterrun](https://ravistakumar.github.io/clatterrun/).
2. Type your idea and tap **ChatGPT**, **Claude** or **Gemini**. Your request is copied and the chat opens. Any other chatbot works too.
3. Paste it into the chat and send it. The answer looks like code. That is right: copy all of it.
4. Come back and press **Paste the answer**.
5. Press **Go!** Then save it as a video and send it to someone.

No chatbot at hand? Press **Build it by hand** and tap parts into place: ramps, dominoes, cannons, trampolines and more. Drag them along the row to move them, or tap any part of the machine to change it. If the machine gets stuck, you see the last moment again in slow motion, and **Fix it for me** finds a small change that works. **Surprise me** makes one up.

The whole app is one file, so you can also keep it: open [`clatterrun.html`](clatterrun.html) here on GitHub, press the download button, and open the saved file on your computer. It works offline. clatterrun itself sends nothing anywhere: the only thing that sees your idea is the chatbot you paste it into.

## How it works

```mermaid
flowchart TD
    A[Your idea] --> B[Your AI writes<br/>a small recipe]
    B --> C[clatterrun<br/>runs it five times with real physics]
    C -->|good| D[Press Go, send it to someone]
    C -->|a problem| E[A message to paste<br/>back to your AI]
    E --> B
```

## Let your AI agent do all of it

You need [Node.js](https://nodejs.org) 20 or newer and a copy of this repository. There is nothing else to install.

**Apps that support MCP** (Claude Desktop, Cursor and many others): add this to the app's MCP settings, with your own path.

```json
{
  "mcpServers": {
    "clatterrun": { "command": "node", "args": ["/path/to/clatterrun/bin/clatterrun.mjs", "mcp"] }
  }
}
```

Then say "make a chain-reaction machine for Maya's birthday". The page lands in a `clatterrun` folder in your home folder.

**Coding agents** (Claude Code, Codex and others that read skills): point the agent at [`skills/clatterrun/SKILL.md`](skills/clatterrun/SKILL.md).

**Scripts:**

```bash
node bin/clatterrun.mjs make examples/birthday.json
```

It exits with 0 when the machine works and 1 when the recipe needs changes, and says which. `--json` prints the same as data.

## What a recipe looks like

<details>
<summary>See a complete example</summary>

This is all the AI has to write:

```json
{
  "name": "Wake up, Dad",
  "ball": "🍊",
  "steps": [
    { "kind": "ramp", "length": 4, "steep": "medium", "say": "6:59 am. One orange escapes." },
    { "kind": "dominoes", "count": 9, "look": "📚", "say": "There goes the bookshelf." },
    { "kind": "windmill", "look": "🥞", "say": "Pancakes: flipped." },
    { "kind": "cannon", "look": "☕", "say": "Coffee is ready. Stand back." }
  ],
  "finish": { "look": "⏰", "message": "Good morning, Dad!" }
}
```

There are nine parts: ramp, stairs, dominoes, cradle, trampoline, seesaw, windmill, bucket and cannon. Dominoes can play a tune, and a row that grows can bring down giants. The full format is in the [guide the AI reads](skills/clatterrun/SKILL.md), and there are five machines to start from in [`examples`](examples).

</details>

## Good to know

- clatterrun is brand new. Not every idea works the first time. We gave 300 machines made of eight random parts one push each, and 277 ran every step to the end (`node scripts/random.mjs`).
- Emoji look a little different on each phone and computer.
- Machines run on the screen. clatterrun doesn't promise that one built from real wood would do the same.
- If your system is set to reduce motion, the camera stays still and shows the whole machine.

## Licence

[MIT](LICENSE). The machines you make are yours.

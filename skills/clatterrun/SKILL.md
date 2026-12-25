---
name: clatterrun
description: Make a chain-reaction machine (Rube Goldberg machine) that runs in the browser with real physics and ends in a message. Use when someone asks for a chain reaction, a Rube Goldberg or Heath Robinson machine, a domino run, a silly machine, or a playful animated birthday card, invitation, thank-you or announcement. Tests whether the machine really works before you hand it over.
license: MIT
---

# clatterrun

You describe the machine as a small JSON recipe. The clatterrun program builds it, runs the physics several times and says whether it works. Never write the animation yourself.

## Steps

1. Write the recipe to a file such as `machine.json`, following the guide below.
2. Run `node <clatterrun folder>/bin/clatterrun.mjs make machine.json`. The clatterrun folder is two levels above this file.
3. If it says where the machine stops, change the recipe and run it again until it works. Read the tips too: a machine that works in only 3 of 5 test runs is worth improving.
4. Give the user the HTML page. It opens in any browser, also without internet. They press Go.

## Recipe guide

A machine is a list of steps. A ball rolls into each step, and the step sends a ball on to the next one. You choose the steps and their order. clatterrun places everything, turns the machine around at the walls, runs real physics, and says whether the ball makes it. You never write positions.

STEPS: every step has a "kind". The other fields are optional.
- "ramp": "length" 2 to 8, "steep": "gentle", "medium" or "steep". Gives the ball speed.
- "stairs": "count" 2 to 9. The ball bounces down.
- "dominoes": "count" 2 to 30 (at most 80 in the whole machine), "size": "small", "medium", "large" or "giant", "weight": "light", "normal" or "heavy". "grow": true makes each one 10% bigger than the last (then "count" is at most 14, and "size" is small or medium). "tune": notes like "C4 C4 D4 C4 F4 E4". Each falling domino plays the next note, so use one domino per note.
- "cradle": "count" 1 to 5 hanging balls. The first is hit, the last swings out.
- "trampoline": "count" 1 to 5. The ball bounces across them.
- "seesaw": the ball rolls over the middle and it tips.
- "windmill": the ball falls on the sails and turns them.
- "bucket": the ball drops into a bucket, which sinks and pulls open a gate for the next ball.
- "cannon": the ball lands on a button, a fuse burns, and the next ball is fired up to a higher shelf.

LOOKS AND STORY, on any step
- "look": one emoji. It is drawn on the dominoes, cradle balls, sails, bucket or cannon. No effect on a ramp, stairs, trampoline or seesaw.
- "color": "#rrggbb" for that step's main parts.
- "say": a caption of at most 60 characters, shown when the ball gets there.

THE REST
- "name": the machine's name.
- "ball": one emoji for the rolling balls.
- "colors": {"wall": "#rrggbb", "wood": "#rrggbb"}. Pick a wall colour that the parts stand out from.
- "finish": {"look": one emoji, "message": the big text at the end, at most 90 characters}.

RULES THAT MAKE IT WORK
- Every step uses up speed, except ramps, stairs and cannons. Put a ramp before heavy or giant dominoes, a cradle of 4 or 5, or a seesaw.
- Light things can't tip giant ones. Let a row grow instead.
- Use 6 to 10 steps, at most 14. Don't repeat a kind twice in a row, and use at least 5 different kinds.
- Tell a small story. Each caption should be funny or build up to the message, and the emoji should fit the theme. The message is the point of the whole machine.

## Example

```json
{
  "name": "Wake up, Dad",
  "ball": "🍊",
  "colors": { "wall": "#bfe3e0", "wood": "#c98a4b" },
  "steps": [
    { "kind": "ramp", "length": 4, "steep": "medium", "say": "6:59 am. One orange escapes." },
    { "kind": "dominoes", "count": 9, "size": "medium", "look": "📚", "say": "There goes the bookshelf." },
    { "kind": "windmill", "look": "🥞", "color": "#f3a712", "say": "Pancakes: flipped." },
    { "kind": "bucket", "look": "🐟", "color": "#2e86ab" },
    { "kind": "cannon", "look": "☕", "say": "Coffee is ready. Stand back." },
    { "kind": "stairs", "count": 5 }
  ],
  "finish": { "look": "⏰", "message": "Good morning, Dad!" }
}
```

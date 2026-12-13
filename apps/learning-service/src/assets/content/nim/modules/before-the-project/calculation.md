# Keep yesterday and calculate today

## A measurement and a correction

A sensor reads two degrees low. You want to keep the original number so a gardener can audit the correction. Use a second name for the answer. Read `raw + 2` as “look up raw and add two.” A small piece of code that yields a value is called an expression.

When the formula becomes a rule you can write `let corrected = raw + 2`. The right side is evaluated once when execution reaches this line. This differs from a spreadsheet cell that recalculates whenever another cell changes.

## Run on your computer

Keep the setup from the opening lesson. Replace the contents of `main.nim` with the complete program below and save it. Run the command again after every edit.

```nim
var raw = 16
let corrected = raw + 2
raw = 19
echo raw, " / ", corrected
```

Run `nim c -r --hints:off main.nim` from the project folder.

## Predict before you run

Will the second number on the screen be 18 or 21? At which line was it decided?

<details>
<summary>Check the reasoning</summary>

It is 18. The calculation happened on line two, before the new reading arrived.

</details>

### Expected output

```text
19 / 18
```

## Read the syntax

The word `var` lets us assign a later reading to raw. First raw holds 16. The next line works out 16 plus 2 and keeps 18 under corrected. The third line replaces 16 with 19. It leaves the earlier answer alone. The final line prints the newer raw reading alongside the older correction. The slash is text here.

There is a bug in the story even though the code runs. A reader might assume those numbers came from the same moment. Keeping each measurement fixed with `let` would help expose an accidental update.

## Try a change

Move `raw = 19` above the calculation. Then replace var with let and try again.

<details>
<summary>Compare your result</summary>

Moving the assignment produces `19 / 21`. Using let makes the later assignment illegal. Use a new name for the second measurement if you need to keep both.

</details>

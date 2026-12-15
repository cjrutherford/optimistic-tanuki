# Make the indentation tell the truth

## Which actions depend on the cold?

The greenhouse needs two instructions on cold mornings and a log entry every morning. Nim makes the outline of this rule visible. The word `if` begins a question. Read `reading < 5` as “is reading less than five?” The colon at the end announces a group of instructions, called a block.

Indent each line in the group by the same two spaces. Move back to the left edge when the group ends. Use spaces consistently. This is how the computer identifies the lines that depend on the answer.

## Run on your computer

Keep the setup from the opening lesson. Replace the contents of `main.nim` with the complete program below and save it. Run the command again after every edit.

```nim
let reading = 4
if reading < 5:
  echo "Cover plants"
  echo "Close vent"
echo "Logged"
```

Run `nim c -r --hints:off main.nim` from the project folder.

## Predict before you run

Which line would still appear on a warm day? How can you tell without reading the messages?

<details>
<summary>Check the reasoning</summary>

Logged begins at the outer level. The amount of space before echo reveals that it is independent of the question.

</details>

### Expected output

```text
Cover plants
Close vent
Logged
```

## Read the syntax

Four is less than five, so execution steps into the group. The two actions run from top to bottom. The final echo lines up with if. It belongs to the main sequence and runs regardless of the temperature.

Now follow the same outline with a reading of eight. The question is false. Jump straight to the next line at the left edge. You can find it by covering the indented lines with a card. This is the readability goal in action.

## Try a change

Set reading to 5. Run once. Then put two spaces before the last echo and run again.

<details>
<summary>Compare your result</summary>

At exactly five, the original prints only Logged. With the extra spaces nothing prints because all three actions depend on the temperature. Restore the final line to the left edge. You will see the same grouping rule inside a reusable calculation soon.

</details>

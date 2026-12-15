# Tell a reading from its label

## Store the reading once

Suppose you write the temperature at the top of a page and refer to it twice. When you correct the reading, you want to change one place. Give the number a name. `let` introduces a name whose value stays fixed. `reading` is a word we choose. `=` gives it the value on the right.

An integer is a whole number. In `let reading = 18`, the unquoted digits tell Nim enough to choose an integer type. This is called type inference. You can write `let reading: int = 18` to make the same choice visible. The colon introduces the kind of value.

## Run on your computer

Keep the setup from the opening lesson. Replace the contents of `main.nim` with the complete program below and save it. Run the command again after every edit.

```nim
let reading = 18
echo "reading"
echo reading
```

Run `nim c -r --hints:off main.nim` from the project folder.

## Predict before you run

If the first line changes to `let reading = 21`, which output line changes?

<details>
<summary>Check the reasoning</summary>

Only the second output line refers to the stored number. The first still spells reading.

</details>

### Expected output

```text
reading
18
```

## Read the syntax

The first line prepares a value and produces no visible output. The second line has quotes, so Nim sends the letters r through g to the terminal. On the third line Nim looks up the name and sends the number it finds.

Think about a thermometer reading of zero. The number `0` can take part in arithmetic. The text `"0"` is a character you might put on a sign. They look alike when displayed. The operations you can perform on them differ.

## Try a change

Add `echo "Temperature: ", reading, " C"` at the end. Remove the space just before C and compare.

<details>
<summary>Compare your result</summary>

The commas separate three inputs to echo. You get `Temperature: 18 C` and then `Temperature: 18C`. The wording supplies the spaces. The commas themselves stay invisible.

</details>

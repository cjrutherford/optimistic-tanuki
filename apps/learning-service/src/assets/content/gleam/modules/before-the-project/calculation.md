# Keep two versions of a score

## Numbers for adding, text for showing

A team starts with five points and earns two. The plus sign adds whole numbers. We will name the starting score and the new score separately so we can show both to a referee.

Our display tool expects text. The module `gleam/int` provides tools for whole numbers, also called integers. Its function `int.to_string` turns a number into the digits used to write it. Converting five into the text “5” lets the display use it. The original five remains available for arithmetic.

## Run on your computer

Keep the setup from the opening lesson. Replace the contents of `src/practice.gleam` with the complete program below and save it. Run the command again after every edit.

```gleam
import gleam/io
import gleam/int

pub fn main() {
  let before = 5
  let after = before + 2
  io.println(int.to_string(before))
  io.println(int.to_string(after))
}
```

Run `gleam run --target javascript` from the project folder.

## Predict before you run

If we display before after computing after, which number will before contain?

<details>
<summary>Check the reasoning</summary>

The original is still five. The addition produced a separate value of seven.

</details>

### Expected output

```text
5
7
```

## Read the syntax

Read the nested parentheses from the inside out. In `io.println(int.to_string(after))` find after first. Its value is seven. The inner call produces text containing the digit 7. The outer call displays that text. Each closing parenthesis belongs to one opening parenthesis.

For a slower version replace the last line with two lines. First write `let digits = int.to_string(after)`. Then write `io.println(digits)`. Naming an intermediate answer gives you a place to pause when a line looks crowded.

## Try a change

Change the award to zero. Then try `io.println(after)` without converting the number.

<details>
<summary>Compare your result</summary>

A zero award gives two lines showing 5. Removing the conversion gives a type error because println expects text. Put the conversion back. Watch for the same two steps when the project introduces a pipeline.

</details>

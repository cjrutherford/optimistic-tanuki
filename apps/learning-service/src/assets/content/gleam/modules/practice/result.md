# Parse a score safely

Parsing text can fail. The Result returned by int.parse has two cases. A case expression must cover both. The underscore ignores the error details here.

## Trace the example

The text "8" produces Ok(8). Pattern matching gives the name score to the inner integer. The word "eight" instead produces an Error. Both paths return a string so that the caller can print the result without checking it again.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `src/practice.gleam`. Let’s Go grades the quiz below. Your program runs locally.

```gleam
import gleam/io
import gleam/int

fn label(text: String) -> String {
  case int.parse(text) {
    Ok(score) -> "Score " <> int.to_string(score)
    Error(_) -> "Check input"
  }
}

pub fn main() {
  io.println(label("8"))
  io.println(label("eight"))
}
```

Run `gleam run --target javascript` from the project folder.

### Expected output

```text
Score 8
Check input
```

## Read the syntax

The type of a parsing result has two alternatives. `Ok(score)` is a pattern that matches success and binds the number inside it. `Error(_)` matches failure and deliberately ignores the payload. The underscore gives you no name to use later.

Each arrow separates a pattern from its result. The operator `<>` joins strings, so the integer must first pass through int.to_string. If one branch returned an integer and the other returned text, the whole case would have no single result type.

## Try a change

Try "0" and then an empty string.

<details>
<summary>Compare your result</summary>

Zero is a valid integer, so it prints Score 0. Empty text gives Check input. Keeping both branches separate prevents missing data from looking like a real score.

</details>

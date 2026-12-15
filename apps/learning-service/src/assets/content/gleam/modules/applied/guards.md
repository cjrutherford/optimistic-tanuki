# Reject invalid scores with a guard

A successful parse only establishes that text represents an integer. The competition accepts 0 through 10. Use a guard to apply this rule, then distinguish a number outside the range from a word that never parsed.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `src/practice.gleam`. Let’s Go grades the quiz below. Your program runs locally.

```gleam
import gleam/io
import gleam/int

fn classify(text: String) -> String {
  case int.parse(text) {
    Ok(n) if n >= 0 && n <= 10 -> "valid"
    Ok(_) -> "outside"
    Error(_) -> "unreadable"
  }
}

pub fn main() {
  io.println(classify("0"))
  io.println(classify("11"))
  io.println(classify("ten"))
}
```

Run `gleam run --target javascript` from the project folder.

### Expected output

```text
valid
outside
unreadable
```

## Read the syntax

Read `Ok(n) if n >= 0 && n <= 10 ->` in three stages. First match a successful parse. Then require both comparisons to hold. Finally evaluate the expression after the arrow. The guard can use n because the pattern bound it first.

A failed guard allows matching to continue. The second Ok branch therefore sees successfully parsed integers outside the permitted range. The order of patterns is part of the program’s behavior, so put specific guarded cases ahead of general ones.

## Try a change

Try "-1" and "10". Move the unguarded Ok branch above the guarded one and examine the compiler output.

<details>
<summary>Compare your result</summary>

Minus one is outside. Ten is valid. The general Ok pattern matches every successful parse, so placing it first makes the more specific branch unreachable. Restore the guarded case first.

</details>

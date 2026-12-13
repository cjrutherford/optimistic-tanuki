# Trace the first valid score

Use a list pattern when you want to stop as soon as a match appears. The empty list supplies the stopping case. A nonempty list gives you one value and the remaining list. Each recursive call must make the remaining problem smaller.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `src/practice.gleam`. Let’s Go grades the quiz below. Your program runs locally.

```gleam
import gleam/io
import gleam/int

fn first(entries: List(String)) -> Int {
  case entries {
    [] -> -1
    [head, ..tail] -> case int.parse(head) {
      Ok(n) if n >= 0 -> n
      _ -> first(tail)
    }
  }
}

pub fn main() {
  ["?", "7", "8"]
  |> first
  |> int.to_string
  |> io.println
}
```

Run `gleam run --target javascript` from the project folder.

### Expected output

```text
7
```

## Read the syntax

The pattern `[head, ..tail]` matches a nonempty list. It gives the first item a name and binds the remaining list to tail. The pattern `[]` covers the case where there is no head to read. The brackets in `List(String)` would be wrong because Gleam uses parentheses for this type parameter.

The inner case operates on a parsing result. Its wildcard catches both errors and successful numbers that failed the guard. The call `first(tail)` is the last operation on that path, a tail call.

## Try a change

Trace ["?", "-2", "0", "4"]. What makes -1 safe as the fallback in this version?

<details>
<summary>Compare your result</summary>

The tail shrinks twice before the function returns 0. The input 4 is never parsed. Because negatives are excluded, -1 cannot be a valid result. Use a custom variant if that rule changes.

</details>

# Give a skipped round a name

A missing turn and a turn worth zero points have different meanings. A custom type puts a name on each possibility. Pattern matching introduces a number only in the branch where the points actually exist.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `src/practice.gleam`. Let’s Go grades the quiz below. Your program runs locally.

```gleam
import gleam/io
import gleam/int

pub type Turn {
  Played(Int)
  Skipped
}

fn label(turn: Turn) -> String {
  case turn {
    Played(n) -> int.to_string(n)
    Skipped -> "skip"
  }
}

pub fn main() {
  io.println(label(Played(0)))
  io.println(label(Skipped))
}
```

Run `gleam run --target javascript` from the project folder.

### Expected output

```text
0
skip
```

## Read the syntax

The declaration `pub type Turn` names a type. Inside it, Played and Skipped are constructors, ways of creating a value of that type. `Played(Int)` declares that one piece of data travels with this case. Skipped needs no payload.

In a call, `Played(0)` packages a number. Inside case, `Played(n)` unpacks one. Capitalization helps distinguish the constructor from the local name n. A function accepting Turn cannot accidentally receive an unwrapped integer.

## Try a change

Add a third variant named Pending and run before adding its label. Then handle it explicitly.

<details>
<summary>Compare your result</summary>

The compiler identifies the missing pattern. Add Pending -> "waiting" to the case. If all non-played turns shared a wildcard, the new state would have been silently labeled skip.

</details>

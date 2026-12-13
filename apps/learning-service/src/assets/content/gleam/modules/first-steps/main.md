# Print the scoreboard title

The module gleam/io supplies println. The public main function is the entry point. Replace the generated practice module with this example. Read the program output below the build messages.

## Run on your computer

Install [Gleam](https://gleam.run/getting-started/installing/) and Node.js. Check `gleam --version` and `node --version`. These examples use Gleam 1.19.2 with the JavaScript target. In a terminal run `gleam new practice`, then `cd practice`. Stay beside gleam.toml and allow the first run to download dependencies.

Save this as `src/practice.gleam`. Let’s Go grades the quiz below. Your program runs locally.

```gleam
import gleam/io

pub fn main() {
  io.println("Round one")
}
```

Run `gleam run --target javascript` from the project folder.

### Expected output

```text
Round one
```

## Try a change

Add a second io.println call for Round two.

<details>
<summary>Compare your result</summary>

Put the second call on a new line inside main. You should see the two titles in order. If you see the generated greeting, check that you edited src/practice.gleam.

</details>

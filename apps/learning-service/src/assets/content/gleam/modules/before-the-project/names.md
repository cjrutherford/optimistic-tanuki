# Join words without losing the originals

## Keep a team name for later

The scoreboard needs both the team name and a longer announcement. Read `let team = "Owls"` as “give the text Owls the name team.” The equals sign supplies a meaning for the name. It asks for no comparison.

The two characters `<>` together mean join two pieces of text. Put the left piece first and the right piece second. The result is another piece of text, called a string. A space you want to display needs to be part of one of those pieces.

## Run on your computer

Keep the setup from the opening lesson. Replace the contents of `src/practice.gleam` with the complete program below and save it. Run the command again after every edit.

```gleam
import gleam/io

pub fn main() {
  let team = "Owls"
  let message = "Next: " <> team
  io.println(message)
  io.println(team)
}
```

Run `gleam run --target javascript` from the project folder.

## Predict before you run

Does the second output line also contain Next? Which slip did the joining operation produce?

<details>
<summary>Check the reasoning</summary>

The operation produces message. The original team still holds Owls.

</details>

### Expected output

```text
Next: Owls
Owls
```

## Read the syntax

Make two paper slips. Write Owls on team. For message copy the wording Next, the colon and the space, then copy the contents of team. The first slip remains untouched. The two print instructions let us see both.

Gleam can tell that team holds text because of the quotes around Owls. This ability to work out a type is called inference. Joining a number directly to text will fail the type check. In the next lesson we will choose explicitly how to display a number.

## Try a change

Exchange the two sides of `<>`. Then adjust the wording and spacing to display Owls next.

<details>
<summary>Compare your result</summary>

The simple exchange gives `OwlsNext: `. Use `team <> " next"` to add a space in the right place. The second line remains Owls.

</details>

# Follow a count as it changes

## What should stay fixed?

The room has twelve seats all evening. The number of people inside changes. Zig asks you to mark that difference. Use `const` for the room size and `var` for a name that will receive a new value. Both names hold the same kind of number.

Read `inside = inside + 1;` in time order. Look up the old number on the right, add one, then store the answer under the name on the left. The equals sign here is an instruction to update a value. Reading it like an equation in algebra would make it look impossible.

## Run on your computer

Keep the setup from the opening lesson. Replace the contents of `main.zig` with the complete program below and save it. Run the command again after every edit.

```zig
const std = @import("std");

pub fn main() void {
    const seats: u16 = 12;
    var inside: u16 = 4;
    inside = inside + 1;
    std.debug.print("{d} of {d}\n", .{inside, seats});
}
```

Run `zig run main.zig` from the project folder.

## Predict before you run

Does the first blank show 4 or 5? Why does the room size stay at 12?

<details>
<summary>Check the reasoning</summary>

The update finishes before printing. Only inside appears on the left of that update.

</details>

### Expected output

```text
5 of 12
```

## Read the syntax

Write two columns on paper. Under seats put 12. Under inside put 4, cross out the 4 and put 5 below it. The print line reads the current values in order. The comma inside the bundle separates them. The space on either side of “of” comes from the quoted text.

A fixed name also helps someone reviewing the program. They can stop looking for later assignments to seats. Accidentally writing `seats = seats + 1;` would be caught during compilation.

## Try a change

Move the update below the print line. Then put it back and exchange the two names inside the bundle.

<details>
<summary>Compare your result</summary>

The first edit displays `4 of 12`. The second displays `12 of 5`. Both numbers fit their types, so Zig cannot tell you that the second label is misleading.

</details>

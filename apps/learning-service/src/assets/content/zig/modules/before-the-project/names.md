# Give the sign a number

## A label and a limit

You could write `"12"` on the sign. Later we want to subtract from twelve. For that we need a number, and we want a name that tells the next person what it measures. Read `const seats: u16 = 12;` as “keep the whole number twelve under the fixed name seats.”

The colon introduces a type, a rule about what values fit. The u means unsigned, so zero is the smallest allowed value. A bit is a switch with two positions. Sixteen switches give 65,536 patterns. Counting from zero leaves 65,535 as the largest value. This is a decision about representation. It says nothing about the fire code.

## Run on your computer

Keep the setup from the opening lesson. Replace the contents of `main.zig` with the complete program below and save it. Run the command again after every edit.

```zig
const std = @import("std");

pub fn main() void {
    const seats: u16 = 12;
    std.debug.print("Seats: {d}\n", .{seats});
}
```

Run `zig run main.zig` from the project folder.

## Predict before you run

Which occurrence of seats would you edit to change the label to Capacity without changing the number?

<details>
<summary>Check the reasoning</summary>

Edit the word inside the quotes. The lowercase name outside the quotes is how Zig finds the number.

</details>

### Expected output

```text
Seats: 12
```

## Read the syntax

The equals sign gives the name its initial value. The colon after Seats inside the quotes is ordinary punctuation for the reader. The braces around d mark one blank for a decimal number, the familiar way we write numbers with digits zero through nine. Zig takes the first value from `.{seats}` and fills that blank.

The dot before the braces introduces a bundle whose shape Zig works out from the values. One blank needs one value. Leaving the bundle empty gives the compiler a mismatch to report.

## Try a change

Change 12 to 65535, then to 65536. Predict where the second run will stop. Restore 12.

<details>
<summary>Compare your result</summary>

65535 prints. The compiler rejects 65536 because it needs another bit. Choosing a wider type such as `u32` can hold it. You still need a sensible room limit.

</details>

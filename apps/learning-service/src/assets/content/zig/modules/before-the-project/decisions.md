# Decide before subtracting

## Give the machine a policy

If thirteen people arrive for twelve places, the difference is negative. We chose a number type that cannot hold it. A reader at the door still needs an answer. We will ask a yes-or-no question before doing the subtraction.

`if` introduces a choice. The question in parentheses is `taken > seats`. Read the pointed sign as “is greater than.” A true answer selects the first group of instructions. `else` introduces the group for a false answer. Exactly one group runs.

## Run on your computer

Keep the setup from the opening lesson. Replace the contents of `main.zig` with the complete program below and save it. Run the command again after every edit.

```zig
const std = @import("std");

pub fn main() void {
    const seats: u16 = 12;
    const taken: u16 = 13;
    if (taken > seats) {
        std.debug.print("Check entry\n", .{});
    } else {
        std.debug.print("{d} free\n", .{seats - taken});
    }
}
```

Run `zig run main.zig` from the project folder.

## Predict before you run

Does the program try to calculate twelve minus thirteen before it shows the warning?

<details>
<summary>Check the reasoning</summary>

The subtraction is inside the other path. The decision keeps that operation out of this run.

</details>

### Expected output

```text
Check entry
```

## Read the syntax

Trace a finger from the question to the opening brace after it. Thirteen is greater than twelve, so the first message appears. Skip over the entire else group. That matters because it contains the subtraction. The final brace closes main.

The three kinds of braces now have separate jobs. Around a group of instructions they mark a path. Inside the quoted message they mark a blank. After a dot they collect the answers for those blanks.

## Try a change

Try 12 and then 11 for taken. What changes at exactly 12 if you replace `>` with `>=`, meaning greater than or equal to?

<details>
<summary>Compare your result</summary>

With the original question you get `0 free` and `1 free`. With the new question a full room also triggers the warning. The next seating exercise isolates the arithmetic so you can examine the limits of that operation.

</details>

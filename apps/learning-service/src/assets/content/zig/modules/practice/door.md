# Project · Decide which groups fit

Admit groups in order. This time a rejected group should leave the remaining capacity unchanged. The loop handles errors by continuing with the next group.

## Trace the example

Track the free seats after each group. The count moves from 10 to 7, stays at 7 when nine people arrive and ends at 3. A break in place of continue would turn away the last group even though four people still fit.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.zig`. Let’s Go grades the quiz below. Your program runs locally.

```zig
const std = @import("std");

fn admit(left: u16, n: u16) !u16 {
    if (n > left) return error.TooLarge;
    return left - n;
}

pub fn main() void {
    var left: u16 = 10;
    const groups = [_]u16{ 3, 9, 4 };
    for (groups) |n| {
        left = admit(left, n) catch continue;
    }
    std.debug.print("{d}\n", .{left});
}
```

Run `zig run main.zig` from the project folder.

### Expected output

```text
3
```

## Read the syntax

In `left = admit(left, n) catch continue;` the right side is evaluated before the assignment. On success you get a new count and store it. On error, continue transfers control to the next iteration before the assignment. The semicolon closes the whole statement.

The function parameter named left is local to the call. It receives the current number by value. The function proposes a new count, while the loop owns the decision to accept it. Put a print before and after this statement to see which line a rejection skips.

## Try a change

Track the number of rejected groups in another variable. Test 3, 9, 4 and then 10, 1, 1.

<details>
<summary>Compare your result</summary>

Use a catch block to increment the rejection count before continue. The first run ends with 3 places and 1 rejection. The second ends with 0 places and 2 rejections.

</details>

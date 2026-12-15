# Reject overbooking

The exclamation mark introduces a result that may be an error. Guard the subtraction first. Here catch handles the error by printing a message and leaving main.

## Trace the example

Trace both paths. Ten requested places exceed eight, so the error travels to catch and the return stops the print below it. With a request for seven the catch block is bypassed and left becomes one. A valid result of zero must stay distinct from an error.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.zig`. Let’s Go grades the quiz below. Your program runs locally.

```zig
const std = @import("std");

fn free(seats: u16, taken: u16) !u16 {
    if (taken > seats) return error.Overbooked;
    return seats - taken;
}

pub fn main() void {
    const left = free(8, 10) catch {
        std.debug.print("full\n", .{});
        return;
    };
    std.debug.print("{d}\n", .{left});
}
```

Run `zig run main.zig` from the project folder.

### Expected output

```text
full
```

## Read the syntax

The leading bang in `!u16` forms an error union. Read it as either an unsigned result or one of the errors inferred from the function. `error.Overbooked` is a named error value. A comparison inside parentheses controls the early return.

`catch` acts on the result of the call. Success supplies the number assigned to left. On failure the block prints and returns from main. Changing the block to `catch 0` would supply a replacement number instead. That would make overbooking indistinguishable from a room that fits exactly.

## Try a change

Try a booking of exactly 8. Should the error handler run?

<details>
<summary>Compare your result</summary>

No. Equality is valid and leaves 0. Changing > to >= would reject a booking that fits.

</details>

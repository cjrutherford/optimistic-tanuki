# Reject overbooking

The exclamation mark introduces a result that may be an error. Guard the subtraction first. Here catch handles the error by printing a message and leaving main.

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

## Try a change

Try a booking of exactly 8. Should the error handler run?

<details>
<summary>Compare your result</summary>

No. Equality is valid and leaves 0. Changing > to >= would reject a booking that fits.

</details>

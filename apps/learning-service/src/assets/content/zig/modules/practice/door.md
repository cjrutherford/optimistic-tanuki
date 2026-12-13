# Project · Decide which groups fit

Admit groups in order. This time a rejected group should leave the remaining capacity unchanged. The loop handles errors by continuing with the next group.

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

## Try a change

Track the number of rejected groups in another variable. Test 3, 9, 4 and then 10, 1, 1.

<details>
<summary>Compare your result</summary>

Use a catch block to increment the rejection count before continue. The first run ends with 3 places and 1 rejection. The second ends with 0 places and 2 rejections.

</details>

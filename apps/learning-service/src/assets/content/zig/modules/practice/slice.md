# Add group reservations

The array owns three numbers. Passing its address to a slice parameter gives the function a view with a length. The loop visits each count. Only the running sum needs to change.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.zig`. Let’s Go grades the quiz below. Your program runs locally.

```zig
const std = @import("std");

fn total(groups: []const u16) u16 {
    var sum: u16 = 0;
    for (groups) |n| sum += n;
    return sum;
}

pub fn main() void {
    const groups = [_]u16{ 2, 4, 3 };
    std.debug.print("{d}\n", .{total(&groups)});
}
```

Run `zig run main.zig` from the project folder.

### Expected output

```text
9
```

## Try a change

Replace the groups with an empty array of the same element type.

<details>
<summary>Compare your result</summary>

Use [_]u16{} to get 0. The loop has no entries, so the accumulator keeps its initial value.

</details>

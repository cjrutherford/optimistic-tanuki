# Find a room without inventing a sentinel

The first room that fits might be room zero. Returning zero for a failed search would assign an oversized group to a real room. An optional index, ?usize, represents either an index or no result. A for loop with a second input counts positions alongside values.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.zig`. Let’s Go grades the quiz below. Your program runs locally.

```zig
const std = @import("std");

fn find(rooms: []const u16, need: u16) ?usize {
    for (rooms, 0..) |left, i| {
        if (left >= need) return i;
    }
    return null;
}

pub fn main() void {
    const rooms = [_]u16{ 4, 9, 7 };
    if (find(&rooms, 6)) |i| {
        std.debug.print("room {d}\n", .{i});
    } else {
        std.debug.print("wait\n", .{});
    }
}
```

Run `zig run main.zig` from the project folder.

### Expected output

```text
room 1
```

## Read the syntax

The question mark in `?usize` means an optional value. usize is an unsigned integer suitable for indexing on this target. A null value has no index inside it. In `if (find(&rooms, 6)) |i|`, Zig unwraps the optional only in the success branch. Inside that branch i is an ordinary integer.

In `for (rooms, 0..) |left, i|`, the comma pairs each element with a counter starting at zero. The rooms slice determines how many iterations occur. Returning inside the loop stops the search, while reaching the final return means every room failed the comparison.

## Try a change

Try groups of 4, 10 and 7. Explain why a group of 7 does not take the exact fit.

<details>
<summary>Compare your result</summary>

You get room 0, wait and room 1. The first return ends the search. A smallest-fit rule would need to remember a candidate and examine later rooms too.

</details>

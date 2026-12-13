# Count open seats

A room has 12 seats and 5 reservations. Use immutable bindings for the two inputs. The u16 type holds nonnegative integers. The placeholder {d} displays one integer in decimal, and the dot before the argument list builds a tuple.

## Run on your computer

Install [Zig](https://ziglang.org/learn/getting-started/) and check `zig version`. These examples use 0.15.2. Create an empty folder and open a terminal there. Zig prints debug messages to standard error, so look in the terminal even when a redirected output file is empty.

Save this as `main.zig`. Let’s Go grades the quiz below. Your program runs locally.

```zig
const std = @import("std");

pub fn main() void {
    const seats: u16 = 12;
    const taken: u16 = 5;
    std.debug.print("{d}\n", .{seats - taken});
}
```

Run `zig run main.zig` from the project folder.

### Expected output

```text
7
```

## Try a change

Set taken to 12. What happens if you try to assign to it later?

<details>
<summary>Compare your result</summary>

The difference is 0. A second assignment to a const is a compile error. Use var only for a binding you intend to change.

</details>

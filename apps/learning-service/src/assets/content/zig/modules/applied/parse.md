# Parse a request before changing state

Text from a sign-up form can contain non-digits or a number larger than the room counter can hold. parseInt takes the destination type and numeric base. Catch invalid input before a booking changes anything. Treat a valid zero as a separate policy decision.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.zig`. Let’s Go grades the quiz below. Your program runs locally.

```zig
const std = @import("std");

pub fn main() void {
    const requests = [_][]const u8{ "12", "bad", "70000", "0" };
    for (requests) |text| {
        const n = std.fmt.parseInt(u16, text, 10) catch {
            std.debug.print("invalid\n", .{});
            continue;
        };
        std.debug.print("{d}\n", .{n});
    }
}
```

Run `zig run main.zig` from the project folder.

### Expected output

```text
12
invalid
invalid
0
```

## Read the syntax

Read `[_][]const u8` from right to left. The u8 values are bytes. A read-only slice of them represents each piece of text here. The outer array has an inferred number of these slices.

In `std.fmt.parseInt(u16, text, 10)`, the first argument is a type supplied at compile time. The last argument selects decimal notation. The same parsing operation can produce different integer types without relying on a runtime type tag. Try u8 instead and predict which values above 255 will fail.

## Try a change

Try 65535 and 65536. Add a check after parsing to skip zero-sized groups.

<details>
<summary>Compare your result</summary>

The first fits in 16 unsigned bits. The next integer is too large. Use if (n == 0) continue; after catch. Keeping this separate makes a zero booking distinguishable from malformed input.

</details>

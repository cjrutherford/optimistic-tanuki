# Print a temperature

A sensor reports degrees Celsius. Bind the reading with let, then use echo to print several values on one line. Quoted strings supply the spaces and unit.

## Run on your computer

Install [Nim](https://nim-lang.org/install.html) and check `nim --version`. These examples use Nim 2.2.4 and a C compiler. Work in an empty folder. The c command compiles the file and -r runs the result. Keep indentation consistent inside each block.

Save this as `main.nim`. Let’s Go grades the quiz below. Your program runs locally.

```nim
let reading = 18
echo reading, " C"
```

Run `nim c -r --hints:off main.nim` from the project folder.

### Expected output

```text
18 C
```

## Try a change

Print a second reading of 21 on a new line.

<details>
<summary>Compare your result</summary>

Add another echo with 21 and the unit. Reassigning reading fails because a let binding is immutable.

</details>

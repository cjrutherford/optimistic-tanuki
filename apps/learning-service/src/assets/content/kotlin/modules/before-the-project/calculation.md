# Count cups without changing the price

## Mark the part that can change

A second customer adds another cup. The price stays at 125 cents. A variable is a name that can receive a new value, introduced here by `var`. Put var on the count and val on the price. A reader can now see which part of the order may change.

Use cents so ordinary whole numbers will do. The type `Int` represents whole numbers within a fixed range. The star means multiplication. A dollar sign followed by braces lets us put an entire calculation inside a message.

## Run on your computer

Keep the setup from the opening lesson. Replace the contents of `Main.kt` with the complete program below and save it. Run the command again after every edit.

```kotlin
fun main() {
    val cents = 125
    var cups = 2
    cups = cups + 1
    println("$cups cups")
    println("${cups * cents} cents")
}
```

Run `kotlinc Main.kt -include-runtime -d lesson.jar && java -jar lesson.jar` from the project folder.

## Predict before you run

Will the two output lines refer to the same count? At what point does the count change?

<details>
<summary>Check the reasoning</summary>

Both read three. The assignment completes before either line prints.

</details>

### Expected output

```text
3 cups
375 cents
```

## Read the syntax

First write cents and cups on paper with their starting values. In `cups = cups + 1`, begin on the right. The old two plus one gives three. Replace the old count with three. This line is an assignment, a request to store the result.

In the last message the braces around `cups * cents` tell Kotlin where the calculation ends. It works out three times 125 and puts the digits 375 into the text. These braces live inside the quotes. The outer braces still mark the beginning and end of main.

## Try a change

Move the assignment between the two print lines. Then change cups from var to val and put the assignment back.

<details>
<summary>Compare your result</summary>

You will first see 2 cups alongside 375 cents. Each line reads the count when it runs. A val rejects the update, which would help if the sale was supposed to be final.

</details>

# Give a product a stable name

## Two kinds of words on the receipt

The word Item will appear on every receipt. Tea will change from sale to sale. Separate the fixed wording from the product. Read `val item = "Tea"` as “give the text Tea the fixed name item.” The word `val` means this name will keep its first assignment.

Kotlin infers a type from the value. Here that means it sees quotes and works out that item holds text, called a `String`. You could spell that out with `val item: String = "Tea"`. The colon introduces the kind of value. Leaving the obvious type out keeps a short line easy to read.

## Run on your computer

Keep the setup from the opening lesson. Replace the contents of `Main.kt` with the complete program below and save it. Run the command again after every edit.

```kotlin
fun main() {
    val item = "Tea"
    println("Item: $item")
    println("item")
}
```

Run `kotlinc Main.kt -include-runtime -d lesson.jar && java -jar lesson.jar` from the project folder.

## Predict before you run

How many times will Tea appear? Does the line starting with val print anything?

<details>
<summary>Check the reasoning</summary>

Once. The declaration prepares the value. Only the first println asks for that value.

</details>

### Expected output

```text
Item: Tea
item
```

## Read the syntax

The dollar sign inside the first message tells Kotlin to look up the name that follows. It puts the value there when building the text. This is called a string template. Reading it is like filling a blank on a paper receipt. The colon inside this message simply appears on the receipt.

The next line has no dollar sign. The four letters inside the quotes go straight to the customer. An unquoted `println(item)` would look up the name again.

## Try a change

Change Tea to Coffee. Then insert `item = "Juice"` after the val line and try running again.

<details>
<summary>Compare your result</summary>

Coffee appears in the template. Reassigning a val is rejected. If the customer changes their mind, choose a changeable name with var or make a separate corrected order.

</details>

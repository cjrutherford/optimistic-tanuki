# Give a missing name a meaning

## A guest is still a customer

A receipt may have no customer name. The word `null` represents an absent value. Empty text `""` is a value with zero characters. The text `"null"` is four actual letters. A guest without a supplied name is a good reason to use the first of these.

The question mark in `String?` makes absence an allowed possibility. Plain `String` promises a text value. By writing the question mark we tell future readers where they need to think about missing information.

## Run on your computer

Keep the setup from the opening lesson. Replace the contents of `Main.kt` with the complete program below and save it. Run the command again after every edit.

```kotlin
fun main() {
    val name: String? = null
    val greeting = name ?: "Guest"
    println("Hello, $greeting")
}
```

Run `kotlinc Main.kt -include-runtime -d lesson.jar && java -jar lesson.jar` from the project folder.

## Predict before you run

Will the greeting include null, Guest or an empty space?

<details>
<summary>Check the reasoning</summary>

Guest is the fallback value. There is no supplied name, so Kotlin uses the fallback.

</details>

### Expected output

```text
Hello, Guest
```

## Read the syntax

Read `name ?: "Guest"` as “use the name if one was supplied, otherwise use Guest.” The paired characters `?:` are a single operation, often called the Elvis operator. The question mark on the earlier line describes a type. This pair makes a decision about a particular value.

Here name is missing. Kotlin takes the right side, so greeting holds actual text in either case. That makes the final line straightforward. You have chosen a policy for anonymous purchases and written it beside the value it affects.

## Try a change

Replace null first with `"Ari"` and then with `""`. Finally restore null and remove the question mark from String.

<details>
<summary>Compare your result</summary>

The first version greets Ari. Empty text produces a greeting with no letters after the space. The fallback handles absence only. Removing the question mark makes null an invalid initial value. The checker catches that broken promise before printing.

</details>

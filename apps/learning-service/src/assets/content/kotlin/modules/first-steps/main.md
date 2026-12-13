# How Kotlin works · Label an item

## Why learn Kotlin?

Kotlin is a statically typed language that lets you model a domain with named classes and transform data with functions. On the JVM it can use Java libraries. A common design choice is to make the ordinary case concise while requiring a decision about the awkward case, such as a missing quantity.

In this course, read val as a promise that a name will keep referring to the same value. Later, a question mark on a type says absence is possible. A sealed interface names the possible outcomes of an order. These choices let the compiler catch some missed cases before a customer sees a receipt.

## How this program runs

This course uses Kotlin/JVM. The compiler checks the source and produces JVM bytecode, instructions for the Java virtual machine. A jar bundles those classes. The -include-runtime flag adds the Kotlin runtime library to the jar. You still need Java to run it.

The JVM loads the program and starts main. It manages memory for objects through garbage collection. Kotlin can also target other platforms, so the jar and Java commands describe this course’s target specifically.

## Run on your computer

If you completed the opening module, keep the same folder and tools. Replace the previous program with this one. The setup below is for readers starting here.

Install a JDK and the [Kotlin command-line compiler](https://kotlinlang.org/docs/command-line.html). Check `java -version` and `kotlinc -version`. These examples use Kotlin/JVM 2.1.10. In a new folder compile the file before each run. The second command runs the jar only after compilation succeeds.

Save this as `Main.kt`. Let’s Go grades the quiz below. Your program runs locally.

```kotlin
fun main() {
    val name = "tea"
    val count = 3
    println("$name x$count")
}
```

Run `kotlinc Main.kt -include-runtime -d lesson.jar && java -jar lesson.jar` from the project folder.

### Expected output

```text
tea x3
```

## Read the syntax

| In the program             | How to read it                                                                                                                                 |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `fun main()`               | Declare a function named main. Its parameter list is empty. A function body in braces groups the statements that run together.                 |
| `val name = "tea"`         | The quotation marks make this a String. The compiler infers the type. The longer spelling is `val name: String = "tea"`.                       |
| `val count = 3`            | The unquoted literal gives count the type Int. A new line normally ends a statement here.                                                      |
| `println("$name x$count")` | Inside the string each dollar sign inserts a value. The space and x are literal characters. println writes the completed string and a newline. |

## Trace the example

The compiler creates a jar from the source. Editing Main.kt does not change that jar. If the compile step fails, read its first diagnostic before trying to run an old build. In the output, x is literal text and the two dollar-prefixed names supply values.

## Predict before you run

Add `count = count + 1` before the print call. Which part of that statement conflicts with the declaration? Try a second binding called next instead.

<details>
<summary>Check the reasoning</summary>

The calculation is fine. Assigning its result back to a val is rejected. Either declare count with var if change is part of its job, or keep the original and use `val next = count + 1`. A val holding a mutable object protects the binding, not every field inside the object.

</details>

Further reading in the [language documentation](https://kotlinlang.org/docs/faq.html).

## Try a change

Change the quantity to 4 and rerun both commands.

<details>
<summary>Compare your result</summary>

The result is tea x4. If it still says 3 you probably ran the previous jar without recompiling.

</details>

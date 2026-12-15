# Represent a rejected order

A zero-price sample and a rejected order can both appear to cost zero. Give them different types. A sealed interface limits the alternatives and lets the compiler check that the when expression returns a value for each one.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `Main.kt`. Let’s Go grades the quiz below. Your program runs locally.

```kotlin
sealed interface Order
data class Accepted(val cents: Int) : Order
data class Rejected(val reason: String) : Order

fun describe(order: Order): String = when (order) {
    is Accepted -> "total ${order.cents}"
    is Rejected -> order.reason
}

fun main() {
    println(describe(Accepted(0)))
    println(describe(Rejected("missing quantity")))
}
```

Run `kotlinc Main.kt -include-runtime -d lesson.jar && java -jar lesson.jar` from the project folder.

### Expected output

```text
total 0
missing quantity
```

## Read the syntax

The colon in `Accepted(val cents: Int) : Order` says that Accepted implements Order. The word sealed restricts which direct implementations may exist. A when expression can use that closed set to check that every outcome has a branch.

In `is Accepted ->`, is checks the runtime type. Inside that branch the compiler knows order has a cents property. This is a smart cast. The arrow separates a match from the value returned for that case. Rejected exposes a different property, reason.

## Try a change

Add data object Pending : Order alongside the classes. Observe the error and then add a Pending branch.

<details>
<summary>Compare your result</summary>

The when expression no longer covers every case. Add Pending -> "waiting" inside it. Leaving out a catch-all branch makes a new state visible at compile time.

</details>

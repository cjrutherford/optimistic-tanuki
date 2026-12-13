# Compare two entry points

In a Python script you can write print(3 _ 4) at the top level. Try that with python -c "print(3 _ 4)" first. The Mojo program starts in main. Give the variable a concrete Int type and indent the body.

## Run on your computer

Create a Python 3.13 virtual environment with `python3.13 -m venv .venv`. On Linux or macOS activate it with `source .venv/bin/activate`, then run `python -m pip install mojo==1.2.0`. Check `mojo --version` in that same terminal. This course uses [Python from Mojo](https://mojolang.org/docs/manual/python/). Keep the environment active for every lesson.

Save this as `main.mojo`. Let’s Go grades the quiz below. Your program runs locally.

```mojo
def main():
    var boxes: Int = 3
    print(boxes * 4)
```

Run `mojo main.mojo` from the project folder.

### Expected output

```text
12
```

## Try a change

Run both versions with five boxes.

<details>
<summary>Compare your result</summary>

Both print 20. If Python reports a syntax error at var, check that you used mojo for the .mojo file.

</details>

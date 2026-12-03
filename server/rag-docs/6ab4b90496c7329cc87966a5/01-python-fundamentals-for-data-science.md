# Python Fundamentals for Data Science

Python is the most popular language for data science because it is easy to read and has excellent libraries: NumPy for numbers, pandas for tables, Matplotlib for charts and scikit-learn for machine learning. Before using those libraries, you need solid fundamentals.

## Core data types

- **int** and **float** for numbers. `7 / 2` gives `3.5`, while `7 // 2` gives `3` (floor division).
- **str** for text. Strings are immutable: methods like `.lower()` return a new string.
- **bool** for True and False.
- **None** means "no value", similar to null in JavaScript.

## What is data science?

Data science means using data to answer questions and make better decisions. It combines programming, statistics and knowledge of the subject being studied.

A typical data science project has these steps:

1. Ask a clear question.
2. Collect the data.
3. Clean the data by fixing errors and dealing with missing values.
4. Explore the data using summaries and charts.
5. Build a model if the question needs one.
6. Explain the results clearly.

For example, a school could study attendance and test scores to find students who may need extra help.

## Collections

- **list**: ordered and changeable, `scores = [90, 85, 77]`.
- **tuple**: ordered but unchangeable, `point = (3, 4)`. Use it for fixed records.
- **dict**: key to value mapping, `student = {"name": "Asha", "score": 91}`.
- **set**: unique values only, useful to remove duplicates: `set([1, 1, 2])` gives `{1, 2}`.

## List comprehensions

A list comprehension builds a list in one readable line:

```python
squares = [n * n for n in range(10)]
passed = [s for s in scores if s >= 80]
```

They are faster and clearer than a loop that calls `append` each time.

## Functions

```python
def average(values):
    if not values:
        return 0
    return sum(values) / len(values)
```

Default arguments must not be mutable. `def add(item, items=[])` is a classic bug: the same list is shared between calls. Use `items=None` and create the list inside the function instead.

## Working with data in pandas

pandas organises data in a DataFrame, a table with labelled columns:

```python
import pandas as pd
df = pd.read_csv("students.csv")
print(df.head())
print(df["score"].mean())
top = df[df["score"] > 85]
```

Prefer column operations over Python loops. `df["score"] * 1.1` processes the whole column in optimized C code, which is much faster than iterating row by row.

## Common mistakes

- Mixing up `=` (assignment) and `==` (comparison).
- Indentation errors: Python uses indentation instead of braces, so spaces matter.
- Modifying a list while looping over it, which skips items. Loop over a copy or build a new list.
- Forgetting that ranges exclude the end: `range(1, 5)` gives 1, 2, 3, 4.

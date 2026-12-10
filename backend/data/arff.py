"""Minimal ARFF reader (dense format) returning a pandas DataFrame.

Nominal attributes become string columns, numeric attributes become floats,
and '?' becomes NaN.
"""
import csv
import io
import numpy as np
import pandas as pd

NUMERIC_TYPES = {"numeric", "real", "integer"}


def _split_attribute(line):
    rest = line.strip()[len("@attribute"):].strip()
    if rest[0] in "'\"":
        quote = rest[0]
        end = rest.index(quote, 1)
        name, rest = rest[1:end], rest[end + 1:].strip()
    else:
        name, _, rest = rest.partition(" ")
        if "\t" in name:
            name, _, tail = name.partition("\t")
            rest = tail + " " + rest
        rest = rest.strip()
    return name.strip(), rest.strip()


def read_arff(path):
    names, kinds, rows, in_data = [], [], [], False
    with open(path, encoding="utf-8", errors="replace") as fh:
        for raw in fh:
            line = raw.strip()
            if not line or line.startswith("%"):
                continue
            low = line.lower()
            if in_data:
                rows.append(line)
            elif low.startswith("@attribute"):
                name, kind = _split_attribute(line)
                names.append(name)
                kinds.append("numeric" if kind.lower() in NUMERIC_TYPES or kind.lower().startswith("date") else "nominal")
            elif low.startswith("@data"):
                in_data = True
    parsed = csv.reader(io.StringIO("\n".join(rows)), quotechar="'", skipinitialspace=True)
    table = [[c.strip() for c in r] for r in parsed if r]
    df = pd.DataFrame(table, columns=names)
    df = df.replace("?", np.nan)
    for name, kind in zip(names, kinds):
        if kind == "numeric":
            df[name] = pd.to_numeric(df[name], errors="coerce")
    return df

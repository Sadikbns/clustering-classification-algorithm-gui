"""Dataset registry: built-in datasets (manifest.json) and user uploads."""
import json
import re
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import pandas as pd

from backend.config import DATASETS_DIR, UPLOADS_DIR
from backend.data.arff import read_arff
from backend.utils.errors import ApiError


@dataclass
class Dataset:
    id: str
    label: str
    description: str
    features: pd.DataFrame          # raw features (numeric + nominal, may contain NaN)
    target: np.ndarray              # integer class codes
    target_name: str
    class_names: list
    builtin: bool = True
    categories: dict = field(default_factory=dict)  # nominal column -> sorted categories

    @property
    def numeric_cols(self):
        return [c for c in self.features.columns if c not in self.categories]

    @property
    def nominal_cols(self):
        return list(self.categories)


def _read_table(path: Path, entry: dict) -> pd.DataFrame:
    if path.suffix.lower() == ".arff":
        return read_arff(path)
    na = entry.get("na_values", ["?", "NA", "N/A", ""])
    if entry.get("header", True) is False:
        df = pd.read_csv(path, header=None, na_values=na, skipinitialspace=True)
        cols = entry.get("columns")
        if cols and len(cols) == df.shape[1]:
            df.columns = cols
        else:
            df.columns = [f"attr{i + 1}" for i in range(df.shape[1] - 1)] + ["class"]
        return df
    return pd.read_csv(path, sep=None, engine="python", na_values=na, skipinitialspace=True)


def _build(df: pd.DataFrame, entry: dict, builtin: bool) -> Dataset:
    df = df.copy()
    df.columns = [str(c).strip() for c in df.columns]
    target_name = entry.get("target") or df.columns[-1]
    if target_name not in df.columns:
        raise ApiError(f"Target column '{target_name}' not found. Columns: {', '.join(df.columns)}")
    df = df.drop(columns=[c for c in entry.get("drop_columns", []) if c in df.columns])
    df = df[df[target_name].notna()].reset_index(drop=True)

    y_raw = df[target_name]
    X = df.drop(columns=[target_name])

    # drop identifier-like text columns and columns without any information
    for c in list(X.columns):
        s = X[c]
        if s.isna().all() or s.nunique(dropna=True) <= 1:
            X = X.drop(columns=c)
        elif not pd.api.types.is_numeric_dtype(s) and s.nunique() == len(s) and len(s) > 20:
            X = X.drop(columns=c)
    if X.shape[1] == 0:
        raise ApiError("The dataset has no usable feature column.")

    categories = {}
    for c in X.columns:
        if pd.api.types.is_bool_dtype(X[c]):
            X[c] = X[c].astype(float)
        elif not pd.api.types.is_numeric_dtype(X[c]):
            X[c] = X[c].astype(object).where(X[c].notna(), np.nan)
            X[c] = X[c].map(lambda v: v.strip() if isinstance(v, str) else v)
            categories[c] = sorted(map(str, X[c].dropna().unique()))
            X[c] = X[c].map(lambda v: str(v) if v == v and v is not None else np.nan)
        else:
            X[c] = pd.to_numeric(X[c], errors="coerce").astype(float)

    if pd.api.types.is_float_dtype(y_raw) and (y_raw % 1 == 0).all():
        y_raw = y_raw.astype(int)
    y_str = y_raw.map(lambda v: str(v).strip())
    class_names = sorted(y_str.unique(), key=lambda s: (len(s), s)) if y_str.str.match(r"^-?\d+(\.\d+)?$").all() else sorted(y_str.unique())
    code = {n: i for i, n in enumerate(class_names)}
    y = y_str.map(code).to_numpy(dtype=int)

    return Dataset(
        id=entry["id"], label=entry.get("label", entry["id"]),
        description=entry.get("description", ""), features=X, target=y,
        target_name=target_name, class_names=class_names, builtin=builtin,
        categories=categories,
    )


def _manifest():
    with open(DATASETS_DIR / "manifest.json", encoding="utf-8") as fh:
        return {e["id"]: e for e in json.load(fh)}


def _uploads():
    entries = {}
    for meta in sorted(UPLOADS_DIR.glob("*.json")):
        with open(meta, encoding="utf-8") as fh:
            e = json.load(fh)
        entries[e["id"]] = e
    return entries


_cache = {}


def list_entries():
    items = [dict(e, builtin=True) for e in _manifest().values()]
    items += [dict(e, builtin=False) for e in _uploads().values()]
    return items


def load_dataset(dataset_id: str) -> Dataset:
    if dataset_id in _cache:
        return _cache[dataset_id]
    entry = _manifest().get(dataset_id)
    builtin = True
    base = DATASETS_DIR
    if entry is None:
        entry = _uploads().get(dataset_id)
        builtin, base = False, UPLOADS_DIR
    if entry is None:
        raise ApiError(f"Unknown dataset '{dataset_id}'.", 404)
    df = _read_table(base / entry["file"], entry)
    ds = _build(df, entry, builtin)
    _cache[dataset_id] = ds
    return ds


def summarize(ds: Dataset, preview_rows=8) -> dict:
    X = ds.features
    counts = np.bincount(ds.target, minlength=len(ds.class_names))
    return {
        "id": ds.id, "label": ds.label, "description": ds.description, "builtin": ds.builtin,
        "rows": int(len(X)), "features": int(X.shape[1]),
        "numeric_features": len(ds.numeric_cols), "nominal_features": len(ds.nominal_cols),
        "missing_cells": int(X.isna().sum().sum()),
        "target": ds.target_name,
        "classes": [{"name": n, "count": int(c)} for n, c in zip(ds.class_names, counts)],
        "columns": [{"name": c, "type": "nominal" if c in ds.categories else "numeric",
                     "missing": int(X[c].isna().sum())} for c in X.columns],
        "preview": {"columns": list(X.columns),
                    "rows": X.head(preview_rows).astype(object).where(X.head(preview_rows).notna(), None).values.tolist()},
    }


def save_upload(file_storage, target=None) -> str:
    UPLOADS_DIR.mkdir(exist_ok=True)
    name = Path(file_storage.filename or "upload").name
    ext = Path(name).suffix.lower()
    if ext not in (".csv", ".arff", ".txt", ".data"):
        raise ApiError("Unsupported file type. Upload a .csv or .arff file.")
    slug = re.sub(r"[^a-z0-9]+", "_", Path(name).stem.lower()).strip("_") or "dataset"
    ds_id = f"upload_{slug}"
    dest = UPLOADS_DIR / f"{ds_id}{ext}"
    file_storage.save(dest)
    entry = {"id": ds_id, "label": f"{Path(name).stem} (uploaded)", "file": dest.name,
             "description": "User-uploaded dataset."}
    if target:
        entry["target"] = target
    try:
        _cache.pop(ds_id, None)
        df = _read_table(dest, entry)
        _build(df, entry, False)  # validate
    except ApiError:
        dest.unlink(missing_ok=True)
        raise
    except Exception as exc:
        dest.unlink(missing_ok=True)
        raise ApiError(f"Could not read the file: {exc}")
    with open(UPLOADS_DIR / f"{ds_id}.json", "w", encoding="utf-8") as fh:
        json.dump(entry, fh)
    return ds_id

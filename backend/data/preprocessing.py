"""Preprocessing: missing values, nominal encoding, scaling, subsampling."""
from dataclasses import dataclass

import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import (KBinsDiscretizer, MinMaxScaler, OneHotEncoder,
                                   OrdinalEncoder, StandardScaler)

from backend.config import DEFAULT_MAX_ROWS, MAX_ROWS_LIMIT, RANDOM_SEED
from backend.data.loader import Dataset
from backend.utils.errors import ApiError


@dataclass
class PreprocessOptions:
    missing: str = "impute"      # impute | drop
    encoding: str = "onehot"     # onehot | ordinal
    scaling: str = "standard"    # standard | minmax | none
    max_rows: int = DEFAULT_MAX_ROWS
    seed: int = RANDOM_SEED

    @classmethod
    def from_dict(cls, d):
        d = d or {}
        o = cls()
        o.missing = d.get("missing", o.missing)
        o.encoding = d.get("encoding", o.encoding)
        o.scaling = d.get("scaling", o.scaling)
        o.seed = int(d.get("seed", o.seed))
        o.max_rows = max(50, min(int(d.get("max_rows", o.max_rows)), MAX_ROWS_LIMIT))
        for key, allowed in (("missing", ("impute", "drop")), ("encoding", ("onehot", "ordinal")),
                             ("scaling", ("standard", "minmax", "none"))):
            if getattr(o, key) not in allowed:
                raise ApiError(f"Invalid {key} option '{getattr(o, key)}'.")
        return o


def _scaler(kind):
    return {"standard": StandardScaler(), "minmax": MinMaxScaler(clip=True), "none": None,
            "discretize": KBinsDiscretizer(n_bins=10, encode="ordinal", strategy="uniform")}[kind]


def build_preprocessor(ds: Dataset, opts: PreprocessOptions, scaling=None):
    """ColumnTransformer. `scaling` overrides opts.scaling (model-specific needs).
    Nominal categories come from the full dataset so unseen levels never occur."""
    scaling = scaling or opts.scaling
    steps = []
    num, nom = ds.numeric_cols, ds.nominal_cols
    if num:
        pipe = [("impute", SimpleImputer(strategy="median"))]
        if _scaler(scaling) is not None:
            pipe.append(("scale", _scaler(scaling)))
        steps.append(("num", Pipeline(pipe), num))
    if nom:
        cats = [ds.categories[c] for c in nom]
        pipe = [("impute", SimpleImputer(strategy="most_frequent"))]
        if opts.encoding == "onehot":
            pipe.append(("enc", OneHotEncoder(categories=cats, drop="if_binary",
                                              sparse_output=False, handle_unknown="ignore")))
        else:
            pipe.append(("enc", OrdinalEncoder(categories=cats)))
            if scaling in ("standard", "minmax"):
                pipe.append(("scale", _scaler(scaling)))
        steps.append(("nom", Pipeline(pipe), nom))
    return ColumnTransformer(steps, remainder="drop")


def prepare_frame(ds: Dataset, opts: PreprocessOptions):
    """Apply the missing-value policy; returns (features DataFrame, y, notes)."""
    X, y, notes = ds.features, ds.target, []
    if opts.missing == "drop":
        keep = ~X.isna().any(axis=1).to_numpy()
        if keep.sum() < 20:
            raise ApiError("Dropping rows with missing values leaves too few rows. Use imputation instead.")
        if (~keep).any():
            notes.append(f"{int((~keep).sum())} rows with missing values were removed.")
        X, y = X[keep].reset_index(drop=True), y[keep]
    return X, y, notes


def prepare_matrix(ds: Dataset, opts: PreprocessOptions, subsample=True):
    """Full clustering matrix: (X ndarray, y, notes, info)."""
    X, y, notes = prepare_frame(ds, opts)
    total = len(X)
    if subsample and total > opts.max_rows:
        rng = np.random.default_rng(opts.seed)
        idx = np.sort(rng.choice(total, opts.max_rows, replace=False))
        X, y = X.iloc[idx].reset_index(drop=True), y[idx]
        notes.append(f"Random sample of {opts.max_rows} of {total} rows used "
                     f"(distance-matrix algorithms need an n × n matrix). Raise 'Max rows' to use more.")
    Z = build_preprocessor(ds, opts).fit_transform(X)
    return np.asarray(Z, dtype=float), y, notes, {"rows_total": total, "rows_used": len(X), "n_features": Z.shape[1]}

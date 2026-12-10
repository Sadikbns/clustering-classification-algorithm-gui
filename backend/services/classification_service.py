import time

import numpy as np
from sklearn.metrics import accuracy_score, f1_score, make_scorer, precision_score, recall_score
from sklearn.model_selection import StratifiedKFold, cross_validate, train_test_split
from sklearn.pipeline import Pipeline

from backend.algorithms.classification import CLASSIFIERS
from backend.config import TEST_SIZE
from backend.data.loader import load_dataset
from backend.data.preprocessing import PreprocessOptions, build_preprocessor, prepare_frame
from backend.metrics.classification_metrics import evaluate
from backend.utils.errors import ApiError
from backend.utils.serialization import to_jsonable

CV_SCORING = {
    "accuracy": make_scorer(accuracy_score),
    "precision": make_scorer(precision_score, average="macro", zero_division=0),
    "recall": make_scorer(recall_score, average="macro", zero_division=0),
    "f1": make_scorer(f1_score, average="macro", zero_division=0),
}


def run(payload):
    ds = load_dataset(payload.get("dataset"))
    opts = PreprocessOptions.from_dict(payload.get("preprocessing"))
    models = payload.get("models") or []
    if not models:
        raise ApiError("Select at least one classifier.")
    X, y, notes = prepare_frame(ds, opts)
    warnings = list(notes)

    counts = np.bincount(y)
    present = counts[counts > 0]
    stratify = y if present.min() >= 2 else None
    if stratify is None:
        warnings.append("A class has a single example, so the split is not stratified.")
    try:
        Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=TEST_SIZE, random_state=opts.seed, stratify=stratify)
    except ValueError:
        Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=TEST_SIZE, random_state=opts.seed)
        warnings.append("Stratified split was not possible; a plain random split was used.")

    cv_cfg = payload.get("cv") or {}
    n_splits = None
    if cv_cfg.get("enabled"):
        n_splits = int(cv_cfg.get("k", 5))
        n_splits = min(n_splits, int(present.min()))
        if n_splits < 2:
            warnings.append("Cross-validation skipped: the smallest class has fewer than 2 examples.")
            n_splits = None
        elif n_splits != int(cv_cfg.get("k", 5)):
            warnings.append(f"CV folds reduced to {n_splits} (smallest class has {int(present.min())} examples).")

    results = []
    for spec in models:
        model = CLASSIFIERS.get(spec.get("name"))
        if model is None:
            raise ApiError(f"Unknown classifier '{spec.get('name')}'.")
        params = spec.get("params") or {}
        scaling = model.forced_scaling(params) or opts.scaling
        pipe = Pipeline([("prep", build_preprocessor(ds, opts, scaling)), ("clf", model.build(params))])
        t0 = time.perf_counter()
        pipe.fit(Xtr, ytr)
        pred = pipe.predict(Xte)
        elapsed = (time.perf_counter() - t0) * 1000
        entry = {"model": model.key, "label": model.label, "params": params, "elapsed_ms": elapsed,
                 "scaling": scaling, "warnings": model.warnings(ds), **evaluate(yte, pred, ds.class_names)}
        if n_splits:
            cv = cross_validate(pipe, X, y, scoring=CV_SCORING, error_score="raise",
                                cv=StratifiedKFold(n_splits, shuffle=True, random_state=opts.seed))
            entry["cv"] = {"folds": n_splits, **{m: {"mean": float(cv[f"test_{m}"].mean()),
                                                      "std": float(cv[f"test_{m}"].std())} for m in CV_SCORING}}
        results.append(entry)

    return to_jsonable({
        "dataset": {"id": ds.id, "label": ds.label, "target": ds.target_name},
        "class_names": ds.class_names, "train_size": len(ytr), "test_size": len(yte),
        "test_fraction": TEST_SIZE, "results": results, "warnings": warnings})

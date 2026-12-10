import time

import numpy as np

from backend.algorithms.clustering import CLUSTERING
from backend.algorithms.clustering.base import wcss
from backend.data.loader import load_dataset
from backend.data.preprocessing import PreprocessOptions, prepare_matrix
from backend.metrics import clustering_metrics
from backend.services.dendrogram import dendrogram_payload
from backend.services.projection import project
from backend.utils.errors import ApiError
from backend.utils.serialization import to_jsonable
from sklearn.metrics import silhouette_score


def _context(payload):
    algo = CLUSTERING.get(payload.get("algorithm"))
    if algo is None:
        raise ApiError("Unknown clustering algorithm.")
    ds = load_dataset(payload.get("dataset"))
    opts = PreprocessOptions.from_dict(payload.get("preprocessing"))
    X, y, notes, info = prepare_matrix(ds, opts)
    return algo, ds, opts, X, y, notes, info, payload.get("params") or {}


def run(payload):
    algo, ds, opts, X, y, notes, info, params = _context(payload)
    t0 = time.perf_counter()
    res = algo.run(X, params, opts.seed)
    elapsed = (time.perf_counter() - t0) * 1000
    labels = np.asarray(res.labels)
    metric = params.get("metric", "euclidean")
    coords, centers_xy, ratio = project(X, res.centers)

    warnings = list(notes)
    if (labels == -1).all():
        warnings.append("DBSCAN marked every point as noise. Increase eps or lower min_samples.")
    elif (labels == -1).any():
        warnings.append(f"{int((labels == -1).sum())} points were labelled as noise (shown in grey).")

    ids, counts = np.unique(labels, return_counts=True)
    out = {
        "algorithm": algo.key, "algorithm_label": algo.label, "params": params,
        "dataset": {"id": ds.id, "label": ds.label, "target": ds.target_name, **info},
        "labels": labels, "true_labels": y, "class_names": ds.class_names,
        "coords": coords, "explained_variance": ratio,
        "centers": None if centers_xy is None else {
            "coords": centers_xy, "kind": res.center_kind, "cluster_ids": res.center_labels},
        "sizes": {int(i): int(c) for i, c in zip(ids, counts)},
        "metrics": clustering_metrics.compute(X, labels, y, metric, res),
        "dendrogram": dendrogram_payload(res.linkage, len(X), int(params.get("k", 2))) if res.linkage is not None else None,
        "elapsed_ms": elapsed, "warnings": warnings,
    }
    return to_jsonable(out)


def elbow(payload):
    algo, ds, opts, X, y, notes, info, params = _context(payload)
    if not algo.uses_k:
        values = algo.k_distance(X, params)
        return to_jsonable({"kind": "kdistance", "values": values, "suggested_eps": algo.suggest_eps(values),
                            "min_samples": int(params.get("min_samples", 5)), "warnings": notes})
    k_max = int(payload.get("k_max", 10))
    k_max = max(3, min(k_max, 20, len(X) - 1))
    ks = list(range(2, k_max + 1))
    results = algo.run_for_ks(X, params, opts.seed, ks)
    metric = params.get("metric", "euclidean")
    sil_metric = "cityblock" if metric == "manhattan" else metric
    objective, silhouette = [], []
    for k in ks:
        r = results[k]
        objective.append(r.objective)
        silhouette.append(float(silhouette_score(X, r.labels, metric=sil_metric)) if len(np.unique(r.labels)) > 1 else None)
    return to_jsonable({"kind": "elbow", "ks": ks, "objective": objective, "silhouette": silhouette,
                        "objective_name": results[ks[0]].objective_name, "warnings": notes})

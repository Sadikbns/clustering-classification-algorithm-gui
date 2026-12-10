"""Internal and external clustering evaluation metrics."""
import numpy as np
from sklearn.metrics import (adjusted_rand_score, calinski_harabasz_score, davies_bouldin_score,
                             normalized_mutual_info_score, silhouette_score)

from backend.algorithms.clustering.base import wcss


def purity(y_true, labels):
    total = 0
    for c in np.unique(labels):
        total += np.bincount(y_true[labels == c]).max()
    return total / len(labels)


def compute(X, labels, y_true, metric, result):
    valid = labels != -1
    clusters = np.unique(labels[valid])
    out = {"n_clusters": int(len(clusters)), "n_noise": int((~valid).sum()),
           "silhouette": None, "davies_bouldin": None, "calinski_harabasz": None,
           "inertia": None, "cost": None, "ari": None, "nmi": None, "purity": None}
    Xv, lv = X[valid], labels[valid]
    if 2 <= len(clusters) < len(Xv):
        sil_metric = "cityblock" if metric == "manhattan" else metric
        out["silhouette"] = float(silhouette_score(Xv, lv, metric=sil_metric))
        out["davies_bouldin"] = float(davies_bouldin_score(Xv, lv))
        out["calinski_harabasz"] = float(calinski_harabasz_score(Xv, lv))
    if len(clusters) >= 1:
        out["inertia"] = wcss(X, labels)
    if result.center_kind == "medoid":
        out["cost"] = result.objective
    # external (class column used as ground truth; noise counts as its own group)
    out["ari"] = float(adjusted_rand_score(y_true, labels))
    out["nmi"] = float(normalized_mutual_info_score(y_true, labels))
    out["purity"] = float(purity(y_true, labels))
    return out

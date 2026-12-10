"""Common interface for clustering algorithms."""
from dataclasses import dataclass, field
from typing import Optional

import numpy as np
from scipy.spatial.distance import cdist, pdist, squareform

from backend.utils.errors import ApiError

METRICS = ["euclidean", "manhattan", "cosine"]
_SCIPY_NAME = {"euclidean": "euclidean", "manhattan": "cityblock", "cosine": "cosine"}


def distance_matrix(X, metric):
    return squareform(pdist(X, _SCIPY_NAME[metric]))


def condensed(X, metric):
    return pdist(X, _SCIPY_NAME[metric])


def pairwise(A, B, metric):
    return cdist(A, B, _SCIPY_NAME[metric])


@dataclass
class ClusteringResult:
    labels: np.ndarray
    centers: Optional[np.ndarray] = None       # cluster centres in feature space
    center_kind: Optional[str] = None          # 'centroid' | 'medoid'
    center_labels: Optional[list] = None       # cluster id of each centre
    objective: Optional[float] = None
    objective_name: str = "WCSS"
    linkage: Optional[np.ndarray] = None       # scipy-style linkage matrix (hierarchical)
    extra: dict = field(default_factory=dict)


def cluster_means(X, labels):
    ids = [c for c in np.unique(labels) if c != -1]
    return np.array([X[labels == c].mean(axis=0) for c in ids]), ids


def wcss(X, labels):
    total = 0.0
    for c in np.unique(labels):
        if c == -1:
            continue
        pts = X[labels == c]
        total += float(((pts - pts.mean(axis=0)) ** 2).sum())
    return total


class ClusteringAlgorithm:
    key = ""
    label = ""
    description = ""
    uses_k = True
    params = []   # schema consumed by the UI

    def run(self, X, params, seed) -> ClusteringResult:
        raise NotImplementedError

    def run_for_ks(self, X, params, seed, ks):
        """Results for several k (default: independent runs)."""
        return {k: self.run(X, dict(params, k=k), seed) for k in ks}

    @staticmethod
    def get_k(X, params):
        k = int(params.get("k", 3))
        if k < 2 or k >= len(X):
            raise ApiError(f"k must be between 2 and {len(X) - 1} for this dataset.")
        return k

    @staticmethod
    def get_metric(params, allowed=METRICS):
        m = params.get("metric", "euclidean")
        if m not in allowed:
            raise ApiError(f"Distance '{m}' is not supported by this algorithm.")
        return m

    def schema(self):
        return {"key": self.key, "label": self.label, "description": self.description,
                "uses_k": self.uses_k, "params": self.params}


K_PARAM = {"key": "k", "label": "Clusters (k)", "type": "int", "default": 3, "min": 2, "max": 20, "step": 1}


def metric_param(options=METRICS, default="euclidean", help=None):
    p = {"key": "metric", "label": "Distance", "type": "select", "default": default,
         "options": [{"value": m, "label": m.capitalize()} for m in options]}
    if help:
        p["help"] = help
    return p

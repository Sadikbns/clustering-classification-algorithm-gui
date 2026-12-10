"""K-Medoids (PAM): BUILD initialisation + SWAP phase, from scratch.

The SWAP step evaluates every (medoid, candidate) exchange at once using the
nearest / second-nearest medoid distances (FastPAM-style bookkeeping).
"""
import numpy as np

from .base import K_PARAM, ClusteringAlgorithm, ClusteringResult, distance_matrix, metric_param


def _build(D, k):
    n = len(D)
    medoids = [int(np.argmin(D.sum(axis=1)))]
    nearest = D[:, medoids[0]].copy()
    while len(medoids) < k:
        gain = np.maximum(nearest[:, None] - D, 0).sum(axis=0)
        gain[medoids] = -1
        h = int(np.argmax(gain))
        medoids.append(h)
        nearest = np.minimum(nearest, D[:, h])
    return medoids


def _assign(D, medoids):
    sub = D[:, medoids]
    order = np.argsort(sub, axis=1)
    near = order[:, 0]
    dn = sub[np.arange(len(D)), near]
    ds = sub[np.arange(len(D)), order[:, 1]] if len(medoids) > 1 else dn
    return near, dn, ds


def pam(D, k, init="build", max_iter=100, seed=0):
    n = len(D)
    if init == "random":
        medoids = list(np.random.default_rng(seed).choice(n, k, replace=False))
    else:
        medoids = _build(D, k)
    for _ in range(max_iter):
        near, dn, ds = _assign(D, medoids)
        cost = dn.sum()
        base = np.minimum(D - dn[:, None], 0)                      # n x n (point, candidate)
        corr = np.minimum(D, ds[:, None]) - dn[:, None] - base
        onehot = np.zeros((n, k))
        onehot[np.arange(n), near] = 1
        delta = base.sum(axis=0)[:, None] + corr.T @ onehot        # candidate x medoid
        delta[medoids, :] = np.inf                                  # candidate must be a non-medoid
        h, i = np.unravel_index(np.argmin(delta), delta.shape)
        if delta[h, i] >= -1e-12:
            break
        medoids[i] = int(h)
    near, dn, _ = _assign(D, medoids)
    return np.array(medoids), near, float(dn.sum())


class KMedoidsAlgo(ClusteringAlgorithm):
    key = "kmedoids"
    label = "K-Medoids (PAM)"
    description = "Like K-Means, but each centre is an actual data point (medoid); robust to outliers."
    params = [
        K_PARAM, metric_param(),
        {"key": "init", "label": "Initialisation", "type": "select", "default": "build",
         "options": [{"value": "build", "label": "BUILD (greedy)"}, {"value": "random", "label": "Random"}]},
        {"key": "max_iter", "label": "Max swaps", "type": "int", "default": 100, "min": 10, "max": 500, "step": 10},
    ]

    def run(self, X, params, seed):
        k = self.get_k(X, params)
        metric = self.get_metric(params)
        D = distance_matrix(X, metric)
        medoids, near, cost = pam(D, k, params.get("init", "build"), int(params.get("max_iter", 100)), seed)
        return ClusteringResult(near, X[medoids], "medoid", list(range(k)), objective=cost,
                                objective_name="Total distance to medoids",
                                extra={"medoid_indices": medoids.tolist(), "cost": cost})

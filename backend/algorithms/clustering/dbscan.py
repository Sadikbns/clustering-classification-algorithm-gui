import numpy as np
from sklearn.cluster import DBSCAN
from sklearn.neighbors import NearestNeighbors

from .base import ClusteringAlgorithm, ClusteringResult, cluster_means, metric_param, wcss


class DbscanAlgo(ClusteringAlgorithm):
    key = "dbscan"
    label = "DBSCAN"
    description = "Density-based clustering: finds dense regions of any shape and marks the rest as noise."
    uses_k = False
    params = [
        {"key": "eps", "label": "eps (radius)", "type": "float", "default": 1.0, "min": 0.01, "max": 20, "step": 0.05,
         "help": "Use the k-distance curve in the Elbow tab to pick a value."},
        {"key": "min_samples", "label": "min_samples", "type": "int", "default": 5, "min": 2, "max": 100, "step": 1},
        metric_param(),
    ]

    def run(self, X, params, seed):
        metric = self.get_metric(params)
        eps, ms = float(params.get("eps", 1.0)), int(params.get("min_samples", 5))
        db = DBSCAN(eps=eps, min_samples=ms, metric="cityblock" if metric == "manhattan" else metric).fit(X)
        labels = db.labels_
        centers, ids = cluster_means(X, labels) if (labels != -1).any() else (None, [])
        return ClusteringResult(labels, None, None, None, objective=wcss(X, labels) if len(ids) else None,
                                objective_name="WCSS (noise excluded)")

    def k_distance(self, X, params):
        metric = self.get_metric(params)
        ms = int(params.get("min_samples", 5))
        nn = NearestNeighbors(n_neighbors=min(ms, len(X)), metric="cityblock" if metric == "manhattan" else metric).fit(X)
        dist, _ = nn.kneighbors(X)
        return np.sort(dist[:, -1])[::-1]

    @staticmethod
    def suggest_eps(curve):
        """Knee of the sorted k-distance curve: the point farthest from the chord joining its ends."""
        y = np.asarray(curve, dtype=float)
        if len(y) < 3 or y[0] == y[-1]:
            return float(round(y[len(y) // 2], 2)) if len(y) else 1.0
        x = np.linspace(0, 1, len(y))
        yn = (y - y[-1]) / (y[0] - y[-1])
        knee = int(np.argmax(np.abs(yn - (1 - x))))
        return float(round(y[knee], 2))

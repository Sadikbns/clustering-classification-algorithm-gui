import numpy as np
from sklearn.cluster import KMeans
from sklearn.preprocessing import normalize

from .base import K_PARAM, ClusteringAlgorithm, ClusteringResult, cluster_means, metric_param, wcss


class KMeansAlgo(ClusteringAlgorithm):
    key = "kmeans"
    label = "K-Means"
    description = "Partitions the data around k centroids (cluster means)."
    params = [
        K_PARAM,
        metric_param(["euclidean", "cosine"],
                     help="K-Means minimises squared Euclidean distance. 'Cosine' runs spherical K-Means "
                          "(rows are L2-normalised first). Manhattan is not available."),
        {"key": "n_init", "label": "Restarts", "type": "int", "default": 10, "min": 1, "max": 50, "step": 1},
        {"key": "max_iter", "label": "Max iterations", "type": "int", "default": 300, "min": 10, "max": 1000, "step": 10},
    ]

    def run(self, X, params, seed):
        k = self.get_k(X, params)
        metric = self.get_metric(params, ["euclidean", "cosine"])
        data = normalize(X) if metric == "cosine" else X
        km = KMeans(n_clusters=k, n_init=int(params.get("n_init", 10)),
                    max_iter=int(params.get("max_iter", 300)), random_state=seed).fit(data)
        labels = km.labels_
        centers, ids = cluster_means(X, labels)
        return ClusteringResult(labels, centers, "centroid", ids, objective=wcss(X, labels),
                                objective_name="Inertia (WCSS)", extra={"n_iter": int(km.n_iter_)})

"""AGNES (agglomerative) and DIANA (divisive) hierarchical clustering."""
import heapq
import itertools

import numpy as np
from scipy.cluster.hierarchy import cut_tree, linkage

from backend.utils.errors import ApiError

from .base import (K_PARAM, ClusteringAlgorithm, ClusteringResult, condensed, distance_matrix,
                   metric_param, wcss)


def _result(X, Z, labels):
    return ClusteringResult(labels, linkage=Z, objective=wcss(X, labels), objective_name="WCSS")


class AgnesAlgo(ClusteringAlgorithm):
    key = "agnes"
    label = "AGNES"
    description = "Agglomerative bottom-up clustering: repeatedly merges the two closest clusters."
    params = [
        K_PARAM,
        {"key": "linkage", "label": "Linkage", "type": "select", "default": "ward",
         "options": [{"value": v, "label": v.capitalize()} for v in ("ward", "complete", "average", "single")],
         "help": "Ward only works with Euclidean distance."},
        metric_param(),
    ]

    def _tree(self, X, params):
        method = params.get("linkage", "ward")
        metric = self.get_metric(params)
        if method == "ward" and metric != "euclidean":
            raise ApiError("Ward linkage requires the Euclidean distance. Choose another linkage or distance.")
        return linkage(condensed(X, metric), method=method)

    def run(self, X, params, seed):
        k = self.get_k(X, params)
        Z = self._tree(X, params)
        return _result(X, Z, cut_tree(Z, n_clusters=k).ravel())

    def run_for_ks(self, X, params, seed, ks):
        Z = self._tree(X, params)
        return {k: _result(X, Z, cut_tree(Z, n_clusters=k).ravel()) for k in ks}


# ---------------------------------------------------------------- DIANA

class _Node:
    __slots__ = ("members", "diameter", "children", "order")

    def __init__(self, members, diameter):
        self.members, self.diameter, self.children, self.order = members, diameter, None, None


def _split(D, members):
    """Split one cluster with the splinter-group procedure of Kaufman & Rousseeuw."""
    S = D[np.ix_(members, members)]
    m = len(members)
    if m == 2:
        return members[:1], members[1:]
    total = S.sum(axis=1)
    first = int(np.argmax(total))
    in_b = np.zeros(m, bool)
    in_b[first] = True
    sum_b = S[:, first].copy()
    n_a, n_b = m - 1, 1
    while n_a > 1:
        diff = (total - sum_b) / (n_a - 1) - sum_b / n_b   # avg dist to A minus avg dist to B
        diff[in_b] = -np.inf
        p = int(np.argmax(diff))
        if diff[p] <= 0:
            break
        in_b[p] = True
        sum_b += S[:, p]
        n_a, n_b = n_a - 1, n_b + 1
    return members[~in_b], members[in_b]


def diana_tree(D):
    n = len(D)
    root = _Node(np.arange(n), float(D.max()))
    counter, heap, popped = itertools.count(), [(-root.diameter, 0, root)], []
    while heap:
        _, _, node = heapq.heappop(heap)
        popped.append(node)
        a, b = _split(D, node.members)
        node.children = []
        for part in (a, b):
            diam = float(D[np.ix_(part, part)].max()) if len(part) > 1 else 0.0
            child = _Node(part, diam)
            node.children.append(child)
            if len(part) > 1:
                heapq.heappush(heap, (-diam, next(counter), child))
    return root, popped


def _linkage_from_tree(root, n):
    """Post-order traversal -> scipy linkage matrix, rows sorted by height."""
    rows, stack, ids = [], [(root, False)], {}
    while stack:
        node, done = stack.pop()
        if len(node.members) == 1:
            ids[id(node)] = int(node.members[0])
        elif not done:
            stack.append((node, True))
            for ch in node.children:
                stack.append((ch, False))
        else:
            a, b = (ids[id(c)] for c in node.children)
            ids[id(node)] = n + len(rows)
            rows.append([a, b, node.diameter, len(node.members), n + len(rows)])
    rows = np.array(rows)
    pos = np.lexsort((np.arange(len(rows)), rows[:, 2]))      # by height, ties keep post-order
    new_id = {int(rows[r, 4]): n + i for i, r in enumerate(pos)}
    Z = np.zeros((len(rows), 4))
    for i, r in enumerate(pos):
        a, b = int(rows[r, 0]), int(rows[r, 1])
        Z[i] = [new_id.get(a, a), new_id.get(b, b), rows[r, 2], rows[r, 3]]
    return Z


def _labels_for_k(n, popped, k):
    clusters = {id(popped[0]): popped[0]}
    for node in popped[: k - 1]:
        del clusters[id(node)]
        for ch in node.children:
            clusters[id(ch)] = ch
    labels = np.empty(n, int)
    for i, node in enumerate(clusters.values()):
        labels[node.members] = i
    return labels


class DianaAlgo(ClusteringAlgorithm):
    key = "diana"
    label = "DIANA"
    description = "Divisive top-down clustering: repeatedly splits the cluster with the largest diameter."
    params = [K_PARAM, metric_param()]

    def _build(self, X, params):
        D = distance_matrix(X, self.get_metric(params))
        root, popped = diana_tree(D)
        return _linkage_from_tree(root, len(X)), popped

    def run(self, X, params, seed):
        k = self.get_k(X, params)
        Z, popped = self._build(X, params)
        return _result(X, Z, _labels_for_k(len(X), popped, k))

    def run_for_ks(self, X, params, seed, ks):
        Z, popped = self._build(X, params)
        return {k: _result(X, Z, _labels_for_k(len(X), popped, k)) for k in ks}

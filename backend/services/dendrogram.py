import numpy as np
from scipy.cluster.hierarchy import dendrogram


def dendrogram_payload(Z, n, k, max_leaves=40):
    """Truncated dendrogram geometry + the cut height that yields k clusters."""
    p = int(min(n, max_leaves))
    d = dendrogram(Z, truncate_mode="lastp", p=p, no_plot=True)
    heights = np.sort(Z[:, 2])
    cut = None
    if 2 <= k <= n - 1:
        cut = float((heights[n - k - 1] + heights[n - k]) / 2)
    return {"icoord": d["icoord"], "dcoord": d["dcoord"], "labels": d["ivl"],
            "cut_height": cut, "truncated": n > p}

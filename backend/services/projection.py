import numpy as np
from sklearn.decomposition import PCA


def project(X, centers=None, dims=3):
    """PCA to `dims` components (zero-padded when there are fewer features)."""
    n_comp = min(dims, X.shape[0], X.shape[1])
    pca = PCA(n_components=n_comp, random_state=0).fit(X)

    def tf(M):
        P = pca.transform(M)
        if P.shape[1] < dims:
            P = np.hstack([P, np.zeros((len(P), dims - P.shape[1]))])
        return P

    ratio = list(pca.explained_variance_ratio_) + [0.0] * (dims - n_comp)
    return tf(X), (tf(centers) if centers is not None and len(centers) else None), ratio

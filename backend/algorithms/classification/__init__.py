"""Supervised models: Gaussian NB, Multinomial NB and KNN (scikit-learn estimators)."""
from sklearn.naive_bayes import GaussianNB, MultinomialNB
from sklearn.neighbors import KNeighborsClassifier

from backend.algorithms.clustering.base import METRICS, metric_param

_MNB_NOTE = ("Multinomial NB expects non-negative counts. Continuous features are rescaled "
             "(min-max to [0, 1] or binned) for this model only, so results on continuous data are approximate.")


class Classifier:
    key, label, description, params = "", "", "", []
    scaling = None          # forced scaling for this model (None = user's choice)

    def build(self, p):
        raise NotImplementedError

    def schema(self):
        return {"key": self.key, "label": self.label, "description": self.description,
                "params": self.params, "scaling_note": self.scaling_note()}

    def scaling_note(self):
        return None

    def warnings(self, ds):
        return []

    def forced_scaling(self, p):
        return self.scaling


class GaussianNBModel(Classifier):
    key, label = "gaussian_nb", "Naive Bayes (Gaussian)"
    description = "Assumes each feature is normally distributed within each class. Uses raw (unscaled) values."
    scaling = "none"
    params = [{"key": "var_smoothing", "label": "Variance smoothing", "type": "float",
               "default": 1e-9, "min": 0, "max": 1, "step": 1e-9}]

    def build(self, p):
        return GaussianNB(var_smoothing=float(p.get("var_smoothing", 1e-9)))

    def scaling_note(self):
        return "Uses raw feature values."


class MultinomialNBModel(Classifier):
    key, label = "multinomial_nb", "Naive Bayes (Multinomial)"
    description = "Models features as non-negative counts or frequencies."
    params = [
        {"key": "alpha", "label": "Smoothing (alpha)", "type": "float", "default": 1.0, "min": 0, "max": 10, "step": 0.1},
        {"key": "transform", "label": "Feature transform", "type": "select", "default": "minmax",
         "options": [{"value": "minmax", "label": "Min-max to [0, 1]"}, {"value": "discretize", "label": "Discretize (10 bins)"}]},
        {"key": "fit_prior", "label": "Learn class priors", "type": "bool", "default": True},
    ]

    def build(self, p):
        return MultinomialNB(alpha=max(float(p.get("alpha", 1.0)), 1e-10), fit_prior=bool(p.get("fit_prior", True)))

    def forced_scaling(self, p):
        return "discretize" if p.get("transform") == "discretize" else "minmax"

    def scaling_note(self):
        return _MNB_NOTE

    def warnings(self, ds):
        return [_MNB_NOTE] if ds.numeric_cols else []


class KnnModel(Classifier):
    key, label = "knn", "K-Nearest Neighbors"
    description = "Predicts the majority class among the k closest training points."
    params = [
        {"key": "k", "label": "Neighbors (k)", "type": "int", "default": 5, "min": 1, "max": 50, "step": 1},
        metric_param(),
        {"key": "weights", "label": "Voting", "type": "select", "default": "uniform",
         "options": [{"value": "uniform", "label": "Uniform"}, {"value": "distance", "label": "Distance-weighted"}]},
    ]

    def build(self, p):
        metric = p.get("metric", "euclidean")
        return KNeighborsClassifier(n_neighbors=int(p.get("k", 5)), weights=p.get("weights", "uniform"),
                                    metric="cityblock" if metric == "manhattan" else metric,
                                    algorithm="brute" if metric == "cosine" else "auto")

    def scaling_note(self):
        return "Uses the scaling chosen in the sidebar."


CLASSIFIERS = {m.key: m for m in (GaussianNBModel(), MultinomialNBModel(), KnnModel())}

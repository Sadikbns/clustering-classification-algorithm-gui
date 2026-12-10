import numpy as np
from sklearn.metrics import (accuracy_score, classification_report, confusion_matrix,
                             f1_score, precision_score, recall_score)


def evaluate(y_true, y_pred, class_names):
    codes = list(range(len(class_names)))
    kw = dict(average="macro", zero_division=0)
    report = classification_report(y_true, y_pred, labels=codes, target_names=class_names,
                                   output_dict=True, zero_division=0)
    return {
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "precision": float(precision_score(y_true, y_pred, **kw)),
        "recall": float(recall_score(y_true, y_pred, **kw)),
        "f1": float(f1_score(y_true, y_pred, **kw)),
        "confusion": {"labels": class_names,
                      "matrix": confusion_matrix(y_true, y_pred, labels=codes).tolist()},
        "per_class": [{"class": n, "precision": report[n]["precision"], "recall": report[n]["recall"],
                       "f1": report[n]["f1-score"], "support": int(report[n]["support"])} for n in class_names],
    }

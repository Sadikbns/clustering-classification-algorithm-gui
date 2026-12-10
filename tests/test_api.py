"""Smoke tests: every dataset x every algorithm through the real API.
Run with:  python -m unittest discover -s tests -v
"""
import io
import unittest

from backend.app import create_app

CLASSIFIERS = ["gaussian_nb", "multinomial_nb", "knn"]
CLUSTERERS = ["kmeans", "kmedoids", "agnes", "diana", "dbscan"]


class ApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = create_app().test_client()
        cls.datasets = [d["id"] for d in cls.client.get("/api/datasets").get_json()]

    def test_eleven_builtin_datasets(self):
        self.assertGreaterEqual(len([d for d in self.datasets if not d.startswith("upload_")]), 11)

    def test_clustering_everywhere(self):
        for ds in self.datasets:
            for algo in CLUSTERERS:
                with self.subTest(dataset=ds, algorithm=algo):
                    r = self.client.post("/api/clustering/run", json={
                        "dataset": ds, "algorithm": algo, "params": {"k": 3, "eps": 2.0, "min_samples": 5}})
                    self.assertEqual(r.status_code, 200, r.get_json())
                    body = r.get_json()
                    self.assertEqual(len(body["labels"]), len(body["coords"]))

    def test_classification_everywhere(self):
        models = [{"name": m, "params": {}} for m in CLASSIFIERS]
        for ds in self.datasets:
            with self.subTest(dataset=ds):
                r = self.client.post("/api/classification/run", json={
                    "dataset": ds, "models": models, "cv": {"enabled": True, "k": 5}})
                self.assertEqual(r.status_code, 200, r.get_json())
                body = r.get_json()
                self.assertAlmostEqual(body["test_size"] / (body["test_size"] + body["train_size"]), 0.2, delta=0.02)

    def test_elbow_and_kdistance(self):
        for algo in ("kmeans", "kmedoids", "agnes", "diana"):
            r = self.client.post("/api/clustering/elbow", json={"dataset": "iris", "algorithm": algo, "params": {}})
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.get_json()["ks"][0], 2)
        r = self.client.post("/api/clustering/elbow", json={"dataset": "iris", "algorithm": "dbscan", "params": {}})
        self.assertIn("suggested_eps", r.get_json())

    def test_ward_requires_euclidean(self):
        r = self.client.post("/api/clustering/run", json={
            "dataset": "iris", "algorithm": "agnes", "params": {"k": 3, "linkage": "ward", "metric": "cosine"}})
        self.assertEqual(r.status_code, 400)

    def test_upload_roundtrip(self):
        csv = "a,b,label\n" + "\n".join(f"{i},{i % 7},{'x' if i % 2 else 'y'}" for i in range(60))
        r = self.client.post("/api/datasets/upload", data={"file": (io.BytesIO(csv.encode()), "tiny.csv")},
                             content_type="multipart/form-data")
        self.assertEqual(r.status_code, 200, r.get_json())
        ds = r.get_json()["id"]
        r = self.client.post("/api/clustering/run", json={"dataset": ds, "algorithm": "kmeans", "params": {"k": 2}})
        self.assertEqual(r.status_code, 200)
        import os
        from backend.config import UPLOADS_DIR
        for f in UPLOADS_DIR.glob("upload_tiny*"):
            os.remove(f)


if __name__ == "__main__":
    unittest.main()

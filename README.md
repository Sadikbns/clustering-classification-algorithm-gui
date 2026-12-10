# Clustering & Classification Lab

A local web app for the **Data Mining TP 4**: compare clustering algorithms visually and quantitatively, plus three supervised classifiers.

- **Clustering (unsupervised):** K-Means, K-Medoids (PAM), AGNES, DIANA, DBSCAN
- **Classification (supervised):** Naive Bayes (Gaussian), Naive Bayes (Multinomial), KNN
- **Frontend:** plain HTML, CSS and JavaScript (ES modules), charts with Plotly (bundled, works offline)
- **Backend:** Python (Flask, scikit-learn, SciPy, NumPy, pandas)

## Quick start

```bash
cd clustering-lab
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python run.py                    # opens http://127.0.0.1:5000
```

No internet is needed once the dependencies are installed: Plotly and the fonts live in `frontend/vendor` and `frontend/fonts`.

Run the automated checks (every dataset × every algorithm) with:

```bash
python -m unittest discover -s tests -v
```

## Using the interface

1. **Pick a dataset** in the sidebar (11 built-in, or upload your own CSV/ARFF). Choose how to handle missing values, nominal attributes and scaling.
2. **Clustering tab:** choose an algorithm, set its parameters, press *Run algorithm* (or *Run all five*).
   - **Visualisations:** 2D and 3D scatter (PCA projection, centroids/medoids drawn as large markers), dendrogram (AGNES/DIANA), cluster sizes stacked by true class, elbow curve (k-distance curve for DBSCAN).
   - **Controls:** colour by found clusters or true classes, show/hide centres, point size, click legend entries to hide or isolate clusters.
   - **Comparison table:** every run is kept; best value per metric is highlighted; click a row to inspect it; *Side-by-side* shows the scatter plots together.
3. **Classification tab:** tick classifiers, tune parameters, optionally enable k-fold cross-validation, press *Train and evaluate*. You get a comparison table and chart, confusion matrices and per-class precision/recall/F1.

## Project structure

```
clustering-lab/
├── run.py                       # entry point
├── requirements.txt
├── datasets/                    # built-in data + manifest.json (target column, header, NA markers…)
├── uploads/                     # files uploaded from the UI (created at runtime)
├── backend/
│   ├── app.py                   # Flask app factory, serves the frontend
│   ├── config.py                # paths and defaults (80/20 split, row cap…)
│   ├── api/routes.py            # HTTP endpoints only, no logic
│   ├── data/
│   │   ├── arff.py              # ARFF parser
│   │   ├── loader.py            # dataset registry, class column detection, uploads
│   │   └── preprocessing.py     # imputation, encoding, scaling, subsampling
│   ├── algorithms/
│   │   ├── clustering/          # one file per algorithm + base interface
│   │   └── classification/      # Gaussian NB, Multinomial NB, KNN
│   ├── metrics/                 # clustering and classification metrics
│   ├── services/                # orchestration: run algorithm → metrics → PCA → JSON
│   └── utils/                   # JSON serialisation, errors
├── frontend/
│   ├── index.html
│   ├── css/                     # tokens, base, layout, components
│   ├── js/
│   │   ├── main.js, api.js, state.js
│   │   ├── ui/                  # dataset panel, parameter forms, toasts
│   │   ├── views/               # clustering view, classification view
│   │   ├── charts/              # one Plotly module per chart type
│   │   └── utils/
│   ├── vendor/plotly.min.js
│   └── fonts/
└── tests/test_api.py
```

Algorithm parameters are declared once in the backend (`params` of each algorithm class) and the UI builds its forms from `/api/config`, so adding a parameter needs no frontend change.

## Datasets

| Dataset | Notes handled automatically |
|---|---|
| Iris, Breast, Heart, Diabetes | straightforward numeric data |
| Ecoli | no header in the file, columns are named in `manifest.json` |
| Hepatitis (CSV) | the class is the **first** column (`target` in the manifest) |
| Horse colic | class is `outcome` (not the last column), `?` = missing, ID column dropped, many missing values |
| Contact lenses, Lymphography | nominal attributes, very small / imbalanced classes |
| Hepatitis (ARFF), Hypothyroid | mixed numeric + nominal, missing values; Hypothyroid has 3772 rows and is sampled for clustering |

By default the class column is the last one; the manifest overrides this. For uploads, type the class column name in *Upload your own file* (or leave it empty for the last column). Constant and fully empty columns and ID-like text columns are dropped.

## Algorithms and design choices

**Clustering**

| Algorithm | Implementation | Parameters |
|---|---|---|
| K-Means | scikit-learn | k, distance (Euclidean or Cosine), restarts, max iterations |
| K-Medoids | **from scratch**: PAM (BUILD + SWAP) on a distance matrix | k, distance, initialisation, max swaps |
| AGNES | SciPy linkage | k, linkage (Ward, complete, average, single), distance |
| DIANA | **from scratch**: splinter-group splitting of the cluster with the largest diameter | k, distance |
| DBSCAN | scikit-learn | eps, min_samples, distance |

- K-Means minimises squared Euclidean distance, so Manhattan is not offered. *Cosine* runs spherical K-Means (rows are L2-normalised first).
- Ward linkage only works with Euclidean distance; the UI enforces this.
- DBSCAN labels noise as `-1` (grey crosses). Metrics that need clusters ignore noise points; ARI/NMI/purity treat noise as its own group. *Suggest eps* sets eps at the knee of the k-distance curve.
- K-Medoids, AGNES and DIANA need an n × n distance matrix, so clustering uses at most **Max rows** (default 1500, adjustable up to 3000) randomly sampled rows. Only Hypothyroid exceeds this. A warning is shown whenever sampling happens. Classification always uses every row.
- Projection: all scatter plots use PCA (3 components) computed on the preprocessed data. The axis labels show the explained variance.

**Metrics.** Internal: silhouette, Davies-Bouldin, Calinski-Harabasz, inertia (WCSS), medoid cost. External (the class column is used only here, never for clustering): adjusted Rand index, normalized mutual information, purity.

**Classification**

- **Protocol:** stratified **80 % train / 20 % test** split, plus optional stratified k-fold cross-validation (folds are reduced automatically for tiny classes, with a notice). Reported: accuracy, macro precision, recall and F1, confusion matrix, per-class report.
- **No leakage:** imputation, encoding and scaling are fitted on the training rows only (scikit-learn `Pipeline`).
- **Per-model feature handling:**
  - Gaussian NB uses raw (unscaled) values.
  - KNN uses the scaling chosen in the sidebar (standardisation by default). Distance: Euclidean, Manhattan or Cosine.
  - **Multinomial NB needs non-negative counts.** Features are min-max scaled to [0, 1] (or discretised into 10 bins) for this model only. The UI shows a warning because results on continuous data are approximate.
- Gaussian NB can score poorly on datasets full of one-hot / binary columns (for example Hypothyroid). This comes from the Gaussian assumption, not from a bug.

## API

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/config` | algorithm schemas and defaults |
| GET | `/api/datasets`, `/api/datasets/<id>` | list and describe datasets |
| POST | `/api/datasets/upload` | upload CSV/ARFF (`file`, optional `target`) |
| POST | `/api/clustering/run` | run one clustering algorithm |
| POST | `/api/clustering/elbow` | elbow data (or k-distance + suggested eps for DBSCAN) |
| POST | `/api/classification/run` | train and evaluate classifiers |

## Extending

- **New clustering algorithm:** add a class in `backend/algorithms/clustering/` (subclass `ClusteringAlgorithm`, declare `params`, implement `run`) and register it in that package's `__init__.py`. It appears in the UI automatically.
- **New classifier:** same idea in `backend/algorithms/classification/__init__.py`.
- **New built-in dataset:** drop the file in `datasets/` and add an entry to `manifest.json`.

## Troubleshooting

- *Port 5000 already in use:* change `PORT` in `run.py`.
- *Slow DIANA/AGNES/K-Medoids:* lower **Max rows** in the sidebar.
- *DBSCAN shows only noise:* increase eps, lower min_samples, or press *Suggest eps*.

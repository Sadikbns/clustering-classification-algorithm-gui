from flask import Blueprint, jsonify, request

from backend.algorithms.classification import CLASSIFIERS
from backend.algorithms.clustering import CLUSTERING
from backend.config import DEFAULT_MAX_ROWS, MAX_ROWS_LIMIT, TEST_SIZE
from backend.data import loader
from backend.services import classification_service, clustering_service
from backend.utils.errors import ApiError
from backend.utils.serialization import to_jsonable

api = Blueprint("api", __name__, url_prefix="/api")


def _json():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError("Request body must be JSON.")
    return data


@api.errorhandler(ApiError)
def _api_error(e):
    return jsonify({"error": e.message}), e.status


@api.errorhandler(Exception)
def _unexpected(e):
    import traceback
    traceback.print_exc()
    return jsonify({"error": f"{type(e).__name__}: {e}"}), 500


@api.get("/config")
def config():
    return jsonify({
        "clustering": [a.schema() for a in CLUSTERING.values()],
        "classification": [m.schema() for m in CLASSIFIERS.values()],
        "defaults": {"max_rows": DEFAULT_MAX_ROWS, "max_rows_limit": MAX_ROWS_LIMIT, "test_size": TEST_SIZE},
    })


@api.get("/datasets")
def datasets():
    out = []
    for e in loader.list_entries():
        try:
            s = loader.summarize(loader.load_dataset(e["id"]))
            out.append({k: s[k] for k in ("id", "label", "builtin", "rows", "features", "classes", "missing_cells")})
        except ApiError:
            continue
    return jsonify(to_jsonable(out))


@api.get("/datasets/<dataset_id>")
def dataset(dataset_id):
    return jsonify(to_jsonable(loader.summarize(loader.load_dataset(dataset_id))))


@api.post("/datasets/upload")
def upload():
    f = request.files.get("file")
    if f is None:
        raise ApiError("No file received.")
    ds_id = loader.save_upload(f, (request.form.get("target") or "").strip() or None)
    return jsonify({"id": ds_id})


@api.post("/clustering/run")
def clustering_run():
    return jsonify(clustering_service.run(_json()))


@api.post("/clustering/elbow")
def clustering_elbow():
    return jsonify(clustering_service.elbow(_json()))


@api.post("/classification/run")
def classification_run():
    return jsonify(classification_service.run(_json()))

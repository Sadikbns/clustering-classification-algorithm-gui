"""Central configuration (paths and defaults)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATASETS_DIR = ROOT / "datasets"
UPLOADS_DIR = ROOT / "uploads"
FRONTEND_DIR = ROOT / "frontend"

MAX_UPLOAD_MB = 20
RANDOM_SEED = 42

# Pairwise-distance algorithms (K-Medoids, AGNES, DIANA) need an n x n matrix,
# so the number of rows used for clustering is capped.
DEFAULT_MAX_ROWS = 1500
MAX_ROWS_LIMIT = 3000

TEST_SIZE = 0.20  # 80 / 20 split

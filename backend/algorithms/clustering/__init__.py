from .dbscan import DbscanAlgo
from .hierarchical import AgnesAlgo, DianaAlgo
from .kmeans import KMeansAlgo
from .kmedoids import KMedoidsAlgo

CLUSTERING = {a.key: a for a in (KMeansAlgo(), KMedoidsAlgo(), AgnesAlgo(), DianaAlgo(), DbscanAlgo())}

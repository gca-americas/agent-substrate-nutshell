from .workbench_engine import (
    HoleSpec,
    WorkbenchEngine,
    extract_region,
    find_region_span,
    splice_region,
    validate_content,
)


def create_workbench_router(engine: WorkbenchEngine):
    """Lazily import FastAPI router builder so CLI scripts (carve/verify_holes) work with stdlib only."""
    from .workbench_api import create_workbench_router as _create

    return _create(engine)


__all__ = [
    "HoleSpec",
    "WorkbenchEngine",
    "create_workbench_router",
    "extract_region",
    "find_region_span",
    "splice_region",
    "validate_content",
]

"""ASGI entry point for AutoAd.

Run with: uvicorn main:app --reload
"""

from backend.main import app

__all__ = ["app"]

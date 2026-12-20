# Rezalee AI service (FastAPI). Build context: the ai-service folder.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    ENVIRONMENT=production

WORKDIR /srv
COPY pyproject.toml ./
COPY app ./app
RUN pip install .

# Render and most hosts set PORT; 8000 is the local default.
EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]

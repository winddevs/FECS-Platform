FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    BIBAE_WORK_DIR=/work

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        curl libglib2.0-0 libgomp1 libgl1 libsm6 libxcb1 libxext6 libxrender1 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 10001 app \
    && mkdir -p /work \
    && chown -R app:app /work

WORKDIR /app
COPY pyproject.toml ./
COPY src ./src
COPY assets ./assets
RUN pip install --no-cache-dir . \
    && pip install --no-cache-dir --no-deps --force-reinstall opencv-python-headless==4.14.0.94

USER app
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8080/healthz || exit 1

CMD ["uvicorn", "biba_image_protection.api:app", "--host", "0.0.0.0", "--port", "8080"]

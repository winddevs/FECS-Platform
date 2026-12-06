FROM rust:1.92-slim AS cutout-builder

RUN apt-get update \
    && apt-get install -y --no-install-recommends g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /build
COPY cutout/Cargo.toml cutout/Cargo.lock ./
COPY cutout/src ./src
COPY cutout/tests ./tests
RUN cargo test --release --locked \
    && cargo build --release --locked

FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    BIBAE_WORK_DIR=/work

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        curl libglib2.0-0 libgomp1 libgl1 libsm6 libstdc++6 libxcb1 libxext6 libxrender1 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 10001 app \
    && mkdir -p /work /opt/biba/models \
    && chown -R app:app /work

COPY --from=cutout-builder /build/target/release/biba-cutout /usr/local/bin/biba-cutout

# The model is an audited build input, not a runtime download. Pinning the
# digest makes image builds reproducible and prevents a silent model swap.
ARG CUTOUT_MODEL_URL=https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2net_human_seg.onnx
ARG CUTOUT_MODEL_SHA256=01eb6a29a5c4d8edb30b56adad9bb3a2a0535338e480724a213e0acfd2d1c73c
RUN curl -fsSL --retry 3 "$CUTOUT_MODEL_URL" -o /opt/biba/models/u2net_human_seg.onnx \
    && echo "$CUTOUT_MODEL_SHA256  /opt/biba/models/u2net_human_seg.onnx" | sha256sum -c -

WORKDIR /app
COPY pyproject.toml ./
COPY src ./src
COPY assets ./assets
RUN pip install --no-cache-dir . \
    && pip install --no-cache-dir --no-deps --force-reinstall opencv-python-headless==4.14.0.94

ENV BIBAE_CUTOUT_BINARY=/usr/local/bin/biba-cutout \
    BIBAE_CUTOUT_MODEL=/opt/biba/models/u2net_human_seg.onnx

USER app
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8080/healthz || exit 1

CMD ["uvicorn", "biba_image_protection.api:app", "--host", "0.0.0.0", "--port", "8080"]

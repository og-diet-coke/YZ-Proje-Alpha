# Hesaplayıcı tahmin servisi — Google Cloud Run için.
# Sırlar (DB bağlantısı, Storage anahtarı) imaja KONMAZ; Cloud Run'da Secret Manager'dan ortam değişkeni olarak verilir.
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
COPY pyproject.toml README.md ./
COPY src ./src
RUN pip install ".[db]" && useradd --create-home app
USER app
# Cloud Run PORT değişkenini kendisi verir (varsayılan 8080).
CMD ["sh", "-c", "exec uvicorn alpha_calc.api:app --host 0.0.0.0 --port ${PORT:-8080}"]

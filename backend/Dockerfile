ARG PYTHON_BASE_IMAGE=python:3.12.16-slim-bookworm
FROM ${PYTHON_BASE_IMAGE}

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    DJANGO_SETTINGS_MODULE=config.settings.staging

WORKDIR /app
RUN groupadd --system app && useradd --system --gid app --home-dir /app app
COPY requirements.txt ./requirements.txt
RUN python -m pip install --no-cache-dir --requirement requirements.txt
COPY --chown=app:app . .
RUN mkdir -p /app/staticfiles /app/private-media/public /app/private-media/assessments /app/private-media/patients && chown -R app:app /app/staticfiles /app/private-media
USER app
EXPOSE 8000
CMD ["gunicorn", "config.wsgi:application", "--bind=0.0.0.0:8000", "--workers=1", "--threads=4", "--timeout=60", "--graceful-timeout=20", "--access-logfile=-", "--error-logfile=-", "--capture-output"]

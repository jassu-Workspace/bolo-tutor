# Website sources. The stage is empty, so this folder alone builds the API (Render).
# docker-compose.yml replaces it with ../web-app, and the same image then serves the site.
FROM scratch AS web-src

FROM node:24-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS web
WORKDIR /web
COPY --from=web-src / ./
RUN if [ -f package.json ]; then npm ci && npm run build; else mkdir dist; fi

FROM python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /repo/server
COPY requirements.lock ./
RUN pip install --no-cache-dir -r requirements.lock
# Telugu voice, pinned and checksummed. A failed download does not fail the build.
COPY app/fetch_voice.py ./
RUN python fetch_voice.py ./voices && rm fetch_voice.py
COPY app ./app
COPY content ./content
COPY --from=web /web/dist /repo/web-app/dist
RUN useradd --create-home appuser
USER appuser
EXPOSE 8000
# A host such as Render sets PORT. Behind its proxy, set FORWARDED_ALLOW_IPS so each caller
# keeps its own address for the request limits.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port \"${PORT:-8000}\""]

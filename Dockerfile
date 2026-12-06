ARG HERITAGE_BASE_IMAGE=ghcr.io/gramps-project/grampsweb@sha256:bf672745c0428ec37f398f51a89e07a0dabe4f2abc1038fd0952e358ae0228a3
FROM ${HERITAGE_BASE_IMAGE}
COPY deployment/gedcom-import/heritage_places.py deployment/gedcom-import/install.py /opt/heritage-gedcom/
RUN python3 /opt/heritage-gedcom/install.py
COPY dist /app/static
LABEL org.opencontainers.image.source="https://github.com/gramps-project/gramps-web"

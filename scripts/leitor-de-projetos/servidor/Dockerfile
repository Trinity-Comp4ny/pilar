# Contexto de build: scripts/leitor-de-projetos
#   docker build -f servidor/Dockerfile -t leitor-de-projetos .
FROM python:3.14-slim AS dwg
RUN apt-get update && apt-get install -y --no-install-recommends build-essential pkg-config curl xz-utils ca-certificates
RUN curl -fsSL https://ftp.gnu.org/gnu/libredwg/libredwg-0.15.tar.xz | tar xJ -C /tmp \
 && cd /tmp/libredwg-0.15 && ./configure --prefix=/opt/dwg --disable-bindings --disable-shared \
 && make -j4 && make install

FROM python:3.14-slim
COPY --from=dwg /opt/dwg/bin/dwg2dxf /usr/local/bin/dwg2dxf
WORKDIR /app
COPY servidor/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY ferramentas ferramentas
COPY servidor servidor
RUN useradd --create-home leitor
USER leitor
CMD ["python", "servidor/worker.py"]

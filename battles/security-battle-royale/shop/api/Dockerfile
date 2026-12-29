FROM python:3.11.17-slim@sha256:b7a9e5f6a93d6d4a31f129bbd4bdee69efccb6ded0fb230d78aafaf37af98377
# pip also vendors its own roots. Bootstrap the fixed release by its official hash.
RUN python -m pip install --no-cache-dir "pip @ https://files.pythonhosted.org/packages/3f/06/3e4420302363fbb71be3c7f35ce042f54bfca330e3e66b3a2e3c4cca579f/pip-26.2.2-py3-none-any.whl#sha256=fd7f4dfa8190e014013b9f08f3e973f4e4c26ffd179a204895533a7254813a70"
RUN python -m pip install --no-cache-dir flask==3.1.3 gunicorn==27.0.1 requests==2.34.2 certifi==2026.10.19

COPY customers.sql /data/
RUN python -c "import sqlite3; sqlite3.connect('/data/shop.db').executescript(open('/data/customers.sql').read())"

# The program itself is not in the image. The server mounts it, so that an edit needs no build.
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1
USER nobody
CMD ["gunicorn", "--bind", "0.0.0.0:8000", "--threads", "8", "--worker-tmp-dir", "/dev/shm", "api:app"]

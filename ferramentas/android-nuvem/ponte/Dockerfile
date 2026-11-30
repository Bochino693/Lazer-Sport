FROM python:3.12-slim
# adb (Apache-2.0) e o aapt (lê o nome do pacote do APK); o scrcpy-server (Apache-2.0) da release oficial
RUN apt-get update && apt-get install -y --no-install-recommends adb aapt curl ca-certificates && rm -rf /var/lib/apt/lists/*
ARG SCRCPY=3.1
RUN curl -fsSL -o /opt/scrcpy-server "https://github.com/Genymobile/scrcpy/releases/download/v${SCRCPY}/scrcpy-server-v${SCRCPY}"
ENV SCRCPY_VERSAO=${SCRCPY} SCRCPY_SERVER=/opt/scrcpy-server
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py .
ENV HOME=/tmp
USER nobody
CMD ["python", "app.py"]

FROM debian:bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    bash \
    ca-certificates \
    curl \
    git \
    python3 \
    python3-asyncssh \
    python3-pytest \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /root/.ssh \
    && chmod 700 /root/.ssh

COPY authorized_keys /root/.ssh/authorized_keys
RUN chmod 600 /root/.ssh/authorized_keys

# Install Google Antigravity CLI (agy) into /usr/local/bin/agy
RUN curl -fsSL https://antigravity.google/cli/install.sh | bash -s -- --dir /usr/local/bin \
    && /usr/local/bin/agy --version < /dev/null

WORKDIR /app
COPY ws_sshd.py server.py /app/
EXPOSE 80
CMD ["python3", "-u", "/app/server.py"]

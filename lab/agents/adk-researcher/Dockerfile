FROM python:3.12-slim

RUN mkdir -p /root/.ssh && chmod 700 /root/.ssh
COPY authorized_keys /root/.ssh/authorized_keys
RUN chmod 600 /root/.ssh/authorized_keys

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY ws_sshd.py entrypoint.py app.py ./
EXPOSE 80
CMD ["python3", "-u", "/app/entrypoint.py"]

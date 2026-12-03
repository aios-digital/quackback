# Nightly encrypted backup of the portal: database and uploaded files.
# Same major version as docker/postgres so pg_dump matches the server.
FROM postgres:18

RUN apt-get update \
    && apt-get install -y --no-install-recommends rclone openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd -u 10001 -m portalbackup \
    && install -d -o portalbackup -g portalbackup /backups

COPY --chmod=0755 backup.sh restore.sh /usr/local/bin/

ENV RCLONE_CONFIG=/dev/null
USER portalbackup
ENTRYPOINT []
CMD ["bash", "/usr/local/bin/backup.sh"]

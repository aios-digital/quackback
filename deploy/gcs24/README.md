# The gcs24 customer portal deployment

`docker-compose.coolify.yaml` at the repository root. Set these in Coolify; none has a default.

| Variable                                                  | Meaning                                                                  |
| --------------------------------------------------------- | ------------------------------------------------------------------------ |
| `BASE_URL`                                                | Public https address of the portal                                       |
| `SECRET_KEY`                                              | 32+ random characters; signs sessions and encrypts stored secrets        |
| `POSTGRES_PASSWORD`, `MINIO_ROOT_PASSWORD`                | Random, letters and digits only (one goes into a URL)                    |
| `SOURCE_CODE_URL`                                         | https address of this public repository                                  |
| `SETUP_OWNER_EMAIL`                                       | The only address that may claim first-run setup                          |
| `CLOUDFLARE_TUNNEL_TOKEN`                                 | Named tunnel; route the hostname to `http://app:3000`                    |
| `BACKUP_DEST`                                             | Optional. Empty keeps backups on this server (`portal-backups` volume)   |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT` | Only with an R2 `BACKUP_DEST` (`:s3:<bucket>/gcs24-portal`)              |
| `BACKUP_PASSPHRASE`                                       | Encrypts backups. Keep a copy off the server: without it no backup opens |

## Restore

In the `backup` container, with an empty database already created:

    restore.sh gcs24-portal-<stamp>.tar.enc <database> /tmp/uploads

Then copy the unpacked uploads back into the `quackback` bucket. Restoring also needs the
same `SECRET_KEY`.

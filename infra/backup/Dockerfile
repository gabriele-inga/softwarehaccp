# F-091: backup e prova di ripristino. pg_dump/pg_restore di PostgreSQL 16 e restic (copiato
# dalla sua immagine ufficiale): nessun pacchetto scaricato durante la costruzione.
FROM restic/restic:0.18.0 AS restic

FROM postgres:16-alpine
COPY --from=restic /usr/bin/restic /usr/local/bin/restic
COPY infra/backup/*.sh /opt/backup/
RUN chmod +x /opt/backup/*.sh && mkdir -p /stato /tmp/backup
ENTRYPOINT ["/opt/backup/avvio.sh"]

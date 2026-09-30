-- F-017: il logo dell'azienda è un file dello stesso tenant (FK composta, MATCH SIMPLE: con
-- logo_file_id null il vincolo non si applica). Nello schema Drizzle non compare per evitare
-- il riferimento circolare tenant ↔ file.
ALTER TABLE tenant ADD CONSTRAINT tenant_logo_fk FOREIGN KEY (id, logo_file_id)
  REFERENCES file (tenant_id, id);

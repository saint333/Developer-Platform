-- Un archivo sin organización o sin propietario no es accesible por ningún endpoint.
-- Se eliminan esas filas heredadas antes de exigir ambas referencias (AUD-021).
DELETE FROM "files" WHERE "organization_id" IS NULL OR "owner_id" IS NULL;

ALTER TABLE "files" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "files" ALTER COLUMN "owner_id" SET NOT NULL;

ALTER TABLE "files"
  ADD CONSTRAINT "files_owner_id_fkey"
  FOREIGN KEY ("owner_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

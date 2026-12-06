BEGIN;

ALTER TABLE questionarios DROP CONSTRAINT IF EXISTS "CHK_questionario_max_tentativas";
ALTER TABLE questionarios DROP CONSTRAINT IF EXISTS questionarios_max_tentativas_check;
ALTER TABLE questionarios ALTER COLUMN max_tentativas DROP NOT NULL;
ALTER TABLE questionarios ALTER COLUMN max_tentativas DROP DEFAULT;
UPDATE questionarios SET max_tentativas = NULL WHERE max_tentativas IS NOT NULL;

COMMIT;

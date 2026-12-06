ALTER TABLE cursos
  ADD COLUMN IF NOT EXISTS disponibilidade_dias INTEGER;

ALTER TABLE cursos DROP CONSTRAINT IF EXISTS cursos_disponibilidade_dias_check;
ALTER TABLE cursos ADD CONSTRAINT cursos_disponibilidade_dias_check
  CHECK (disponibilidade_dias BETWEEN 1 AND 36500);

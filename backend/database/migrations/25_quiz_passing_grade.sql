ALTER TABLE public.questionarios
  DROP CONSTRAINT IF EXISTS questionarios_nota_minima_check,
  DROP CONSTRAINT IF EXISTS "CHK_questionario_nota_minima",
  ADD CONSTRAINT "CHK_questionario_nota_minima"
    CHECK (nota_minima BETWEEN 0 AND 100 AND mod(nota_minima, 10) = 0);

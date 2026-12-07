BEGIN;

CREATE TABLE modulos (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  id_curso uuid NOT NULL REFERENCES cursos(id) ON DELETE CASCADE,
  titulo varchar(255) NOT NULL CHECK (btrim(titulo) <> ''),
  ordem integer NOT NULL CHECK (ordem > 0),
  UNIQUE (id_curso, ordem) DEFERRABLE INITIALLY DEFERRED,
  UNIQUE (id_curso, id)
);

ALTER TABLE aulas ADD COLUMN id_modulo uuid NOT NULL;
ALTER TABLE aulas ADD FOREIGN KEY (id_curso, id_modulo)
  REFERENCES modulos(id_curso, id);
CREATE INDEX aulas_modulo_idx ON aulas(id_modulo);

CREATE FUNCTION criar_modulo_inicial() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO modulos (id_curso, titulo, ordem) VALUES (NEW.id, 'Módulo 1', 1);
  RETURN NEW;
END $$;
CREATE TRIGGER curso_modulo_inicial AFTER INSERT ON cursos
FOR EACH ROW EXECUTE FUNCTION criar_modulo_inicial();

-- Older clients and imports may omit the module.
CREATE FUNCTION preencher_modulo_aula() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT id INTO NEW.id_modulo FROM modulos
  WHERE id_curso = NEW.id_curso ORDER BY ordem LIMIT 1;
  RETURN NEW;
END $$;
CREATE TRIGGER aula_modulo_inicial BEFORE INSERT ON aulas
FOR EACH ROW WHEN (NEW.id_modulo IS NULL) EXECUTE FUNCTION preencher_modulo_aula();
COMMIT;

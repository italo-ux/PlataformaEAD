# 🗄️ Database - PlataformaEAD

Documentação do banco de dados PostgreSQL para o projeto PlataformaEAD.

## 📁 Estrutura

```
database/
├── migrations/      # Scripts de versionamento (executar em ordem)
├── seeds/          # Dados iniciais para testes
├── schema.sql      # Esquema completo (backup/referência)
└── README.md       # Este arquivo
```

## 🚀 Como Usar

Execute os comandos abaixo a partir da pasta `backend/`. Substitua
`seu_usuario` e `plataforma_ead` pelos valores do ambiente e configure host e
porta do PostgreSQL quando necessário. O `psql` não carrega `backend/.env`
automaticamente.

Faça backup antes de atualizar um banco com dados. Use `DB_SYNCHRONIZE=false`.
Execute cada comando somente após o anterior terminar com sucesso;
`ON_ERROR_STOP=1` interrompe o arquivo atual, mas não impede que o shell execute
outro comando colado em seguida.

### 1️⃣ Criar o Banco de Dados

```bash
createdb plataforma_ead
```

### 2️⃣ Escolher o caminho de instalação

Para um banco vazio, prefira aplicar as migrations 1 a 25 na sequência abaixo.
Como alternativa, `schema.sql` cria o esquema consolidado em um banco vazio:

```bash
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/schema.sql
```

Escolha apenas um desses caminhos para a instalação inicial. Para atualizar um
banco existente, identifique quais migrations já foram aplicadas e execute
somente as pendentes, em ordem numérica, até a 25. Por exemplo, um banco
atualizado até a 9 precisa das migrations 10 a 25.

Os scripts são executados manualmente, sem um registro automático de versões
aplicadas. Registre cada aplicação no controle de implantação e confira o schema
quando o histórico for desconhecido; a existência de papéis ou de uma tabela
isolada não comprova que todas as migrations anteriores foram executadas.

### 3️⃣ Executar migrations em ordem numérica

Não use ordenação alfabética: ela coloca `10_...` antes de `2_...`.

```bash
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/1_initial_schema.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/2_course_lessons.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/3_roles_and_course_ownership.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/4_password_recovery.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/5_profile_and_bootstrap_flags.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/6_registration_address_from_cep.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/7_student_journey_and_certificates.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/8_trusted_youtube_playback.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/9_course_deletion_cascades.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/10_test_course_environment.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/11_explicit_trail_following.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/12_trail_background_color.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/13_relational_quizzes.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/14_quiz_policy_70_three_attempts.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/15_certificate_templates.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/16_youtube_validation_schedule.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/17_lesson_pdf_attachments.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/18_course_certificado_id.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/19_course_publico_alvo.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/20_unlimited_quiz_attempts.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/21_course_availability_duration.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/22_employee_and_archived_roles.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/23_account_deletion.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/24_course_modules.sql
psql -v ON_ERROR_STOP=1 -U seu_usuario -d plataforma_ead -f database/migrations/25_quiz_passing_grade.sql
```

> Use somente os scripts desta versão: a migração 3 histórica era destrutiva.
> A versão integrada é transacional e não remove dados. Ela aborta se cursos
> ou aulas tiverem proprietários ausentes/inválidos. Faça backup antes de qualquer
> aplicação e forneça um mapeamento explícito de cada registro para um usuário
> existente; o script não inventa proprietários. Scripts já aplicados não devem
> ser repetidos automaticamente. Em caso de erro, interrompa a sequência e
> confira o estado do banco antes de retomar; nem todos os arquivos possuem
> uma transação explícita.

As migrations mais recentes adicionam o ambiente de teste (10), a unicidade do
seguimento de trilhas (11), a cor das trilhas (12), os questionários relacionais
(13), a política de aprovação com nota mínima de 70% e três tentativas (14) e
os modelos persistentes de certificado com snapshot imutável (15). A migration
14 também atualiza essa política nos questionários existentes. A migration 15
semeia uma única vez os três modelos conhecidos, cria um índice parcial que
permite no máximo um padrão e guarda PNGs em `BYTEA`. A migration 16 acrescenta
a próxima data de validação dos vídeos publicados e o índice parcial usado pelo
agendador. A operação está detalhada em `../../docs/README_ESCALABILIDADE.md`.
A migration 17 guarda PDFs de aula em tabela separada, com exclusão em cascata
quando a aula é removida. O arquivo tem limite de 6 MiB; somente metadados são
carregados nas consultas comuns de aulas e cursos.

Em instalações Supabase, após aplicar as migrations até a 25, execute também
`database/supabase-rls.sql` com uma role administrativa. O script é idempotente
e cobre inclusive PDFs, modelos de certificado e imagens de assinatura. A role
`plataformaead_app` e seus grants mínimos devem existir antes da execução; a
API deve conectar com essa role, não com `postgres`. Repita a revisão do script
sempre que uma migration criar uma nova tabela em `public`. Confira no banco
que todas as tabelas da aplicação estão com RLS habilitado e que `anon` e
`authenticated` não receberam grants nelas.

Para validar a sequência em um PostgreSQL descartável, execute
`npm run test:postgres` a partir de `backend/`. O comando exige permissão de
`CREATE DATABASE`, cria e remove um banco temporário e não aplica migrations
ao banco configurado em `DB_NAME`.
Para verificar também o script RLS, use exclusivamente uma instância de teste
descartável com as roles `anon`, `authenticated` e `plataformaead_app` já
criadas, e execute o mesmo comando com `TEST_SUPABASE_RLS=true`. Essa opção
aplica as políticas apenas ao banco temporário criado pelo teste.

Antes da migration 7, diagnostique matrículas duplicadas:

```sql
SELECT id_usuario, id_curso, COUNT(*) AS quantidade
FROM matricula
GROUP BY id_usuario, id_curso
HAVING COUNT(*) > 1;
```

Antes da migration 11, confira também seguimentos duplicados:

```sql
SELECT id_usuario, id_trilha, COUNT(*) AS quantidade
FROM usuario_trilha
GROUP BY id_usuario, id_trilha
HAVING COUNT(*) > 1;
```

Se houver resultados, resolva os registros explicitamente antes de continuar.
A migration 7 aborta diante de matrículas duplicadas e o índice único da 11
falha diante de seguimentos duplicados.

Para diagnosticar cursos legados, depois de confirmar que a coluna
`id_instrutor` existe, consulte registros com proprietário nulo ou ausente:

```sql
SELECT c.id, c.id_instrutor
FROM cursos c LEFT JOIN users u ON u.id = c.id_instrutor
WHERE c.id_instrutor IS NULL OR u.id IS NULL;
```

Se a coluna não existir, todos os cursos precisam de mapeamento antes de impor
a restrição. Faça a inclusão da coluna e o preenchimento aprovado em uma
transação de manutenção separada. A mesma verificação vale para `aulas`.
Não remova registros nem atribua todos a um administrador para contornar o erro.

### 4️⃣ Popular com Dados de Teste

```bash
psql -U seu_usuario -d plataforma_ead -f database/seeds/seed.sql
```

## 📊 Tabelas Principais

### `users`

- Armazena contas de alunos, professores e administradores.
- Campos principais: `id`, `name`, `email`, `password_hash`, `cpf`,
  `is_verified`, `verification_code`, `password_reset_code`,
  `password_reset_expires_at`, `role`, `celular`, `foto_perfil`,
  `must_change_email` e `must_change_password`.

### `cursos`

- Cursos criados por instrutores
- Campos: `id`, `nome`, `descricao`, `id_instrutor`, `categoria`,
  `nivel`, `status` e `publicado_em`.

### `endereco`

- Criado automaticamente no cadastro público a partir do CEP consultado no ViaCEP.
- Guarda `cep`, `rua`, `bairro`, `cidade`, `uf`, `estado` e o
  `complemento` retornado pelo serviço. Campos vazios são gravados como `NULL`.
- Não possui número do imóvel porque essa informação não é fornecida pelo CEP.

### `aulas`

- Aulas que compõem os cursos
- Campos: `id`, `id_curso`, `id_instrutor`, `titulo`, `url_video`,
  `youtube_video_id`, `duracao_segundos`, `youtube_embeddable`,
  `youtube_validado_em`, `duracao_minutos`, `ordem`, etc.
- `duracao_segundos` é informada pela gestão nesta fase. Os campos de validação
  do YouTube permanecem reservados para uma futura reativação da integração.

### `matricula`

- Registro canônico e único por aluno/curso.
- Guarda progresso, conclusão, última aula, tempo estudado e datas.

### `progresso_aula`

- Guarda o snapshot da ordem e intervalos únicos assistidos por matrícula/aula.
- Persistência da duração cadastrada, orçamento temporal validado, retomada,
  percentual e conclusão.

### `sessao_reproducao`

- Sessões sequenciais de player com posição, estado e expiração.
- O índice parcial permite somente uma sessão ativa por progresso de aula.

### `certificados`

- Um certificado por matrícula, com código público e dados congelados.
- Situação `valido` ou `revogado`.
- `modelo_snapshot` congela textos e cores usados na emissão; certificados
  anteriores continuam válidos com valor `NULL` e layout legado.

### `modelos_certificado` e imagens

- `modelos_certificado`: textos, cores, referência idempotente de importação e
  indicador do padrão atual.
- `modelo_certificado_imagens`: logos e assinaturas PNG do modelo em `BYTEA`.
- `certificado_imagens_snapshot`: cópias das imagens ligadas ao certificado,
  para que alterações futuras no modelo não mudem documentos já emitidos.
- O índice `uq_modelo_certificado_padrao` garante no máximo um padrão. A API
  usa também lock transacional para trocar o padrão sem uma janela sem seleção.

### Relações de conteúdo

- `usuario_curso`: vínculo legado; não é usado pela jornada atual.
- `usuario_trilha`: progresso e conclusão de trilhas por usuário.
- `trilha_curso`: ordenação dos cursos dentro de uma trilha.

## 🔐 Papéis de usuário

O cadastro público sempre cria usuários com papel `aluno` e não aceita o campo
`role`. Administradores autenticados cadastram professores e outros
administradores pelo formulário **Cadastrar equipe** no próprio perfil. Essas
contas já nascem verificadas e devem trocar a senha temporária no primeiro
acesso. Nunca mantenha credenciais reais em seeds versionados.

## 🔄 Fluxo de Desenvolvimento

1. **Nova Feature com BD:** Criar arquivo `N_descricao.sql` em `migrations/`
2. **Testar Localmente:** Executar o novo arquivo SQL
3. **Commitar:** Adicionar ao versionamento
4. **Em Produção:** Rodar migrations em ordem

## 📝 Nomear Novas Migrations

Use o padrão:

```
N_descricao_clara.sql
```

Exemplos:

- `2_add_tabela_certificados.sql`
- `3_adicionar_coluna_foto_usuarios.sql`
- `4_criar_indice_performance.sql`

## 🛠️ Conectar com NestJS (TypeORM)

```bash
npm install @nestjs/typeorm typeorm pg
```

Criar `.env`:

```
DB_HOST=localhost
DB_PORT=5432
DB_USER=seu_usuario
DB_PASSWORD=sua_senha
DB_NAME=plataforma_ead
DB_SYNCHRONIZE=false
```

Mantenha `DB_SYNCHRONIZE=false`: o backend recusa iniciar com sincronização
automática habilitada. Aplique as migrations também em bancos descartáveis.
Quando `DB_SSL=true`, o certificado do servidor é verificado; configure
`DB_SSL_CA` com a CA do provedor quando ela não for confiável pelo sistema.

## 📞 Suporte

Para dúvidas sobre as tabelas ou estrutura, consulte o arquivo `schema.sql` ou execute:

```bash
psql -U seu_usuario -d plataforma_ead -c "\d"
```

Para listar todas as tabelas:

```bash
psql -U seu_usuario -d plataforma_ead -c "SELECT tablename FROM pg_tables WHERE schemaname='public';"
```

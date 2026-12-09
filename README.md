# Plataforma EAD

Aplicação de ensino com React, NestJS e PostgreSQL. A jornada principal do
aluno é persistida: login, matrícula, aulas sequenciais em vídeo, PDF ou
questionário, conclusão e certificado PDF verificável.

## Estrutura

- `frontend/`: React, TypeScript, Vite e Tailwind CSS.
- `backend/`: NestJS, TypeORM, JWT e geração de PDF/QR Code.
- `backend/database/migrations/`: migrations SQL aditivas, executadas em ordem.
- `docs/JORNADA_ALUNO.md`: regras de negócio e contratos HTTP da jornada.
- `docs/README_ESCALABILIDADE.md`: coordenação e operação da revalidação de vídeos.

## Pré-requisitos

- Node.js 22 ou superior.
- PostgreSQL 14 ou superior.
- npm.

## Instalação

1. Copie `.env.example` para `backend/.env` e preencha banco, JWT e SMTP.
2. Crie o banco configurado em `DB_NAME`.
3. Faça backup se o banco já contiver dados.
4. Em um banco vazio, aplique as migrations **1 a 25 em ordem numérica**, com
   `ON_ERROR_STOP=1`, seguindo o [guia do banco](backend/database/README.md).
   Em um banco existente, aplique somente as pendentes e pare no primeiro erro.
5. Instale e execute cada aplicação:

```bash
cd backend
npm ci
npm run start:dev

cd ../frontend
npm ci
npm run dev
```

O backend usa `http://localhost:3000`; o frontend usa
`http://localhost:5173`. Configure `VITE_API_URL` se a API estiver em outro
endereço.

## Organização dos cursos

Cada curso começa com **Módulo 1**. No editor de um rascunho, selecione o módulo para cadastrar aulas. Professores responsáveis e administradores podem criar, renomear e ordenar módulos e mover aulas entre eles. Para publicar, todos os módulos precisam ter pelo menos uma aula.

O aluno vê as aulas agrupadas por módulo e avança em uma sequência única. A conclusão da última aula de um módulo libera a primeira do seguinte. A migração 24 pressupõe cursos e aulas vazios. Cursos novos recebem o Módulo 1 automaticamente.

## Jornada por papel

- Aluno: verifica a conta, entra, vê apenas cursos publicados, inicia uma
  matrícula idempotente, assiste às aulas na ordem e recebe o certificado ao
  concluir todas.
- Professor: cria o curso em rascunho, cadastra as aulas, publica e usa a
  pré-visualização sem gerar progresso.
- Administrador: gerencia conteúdo/equipe e consulta as métricas reais de
  matrículas, aulas, cursos concluídos e certificados. Também gerencia os
  modelos persistentes usados nas próximas emissões.

### Modelos de certificado

A tela administrativa `/certificados` lista, cria, edita e define o modelo
padrão através da API. Logos e assinaturas PNG são persistidos em `BYTEA` no
PostgreSQL, com limite de 1 MiB por arquivo e até quatro itens de cada tipo.
Na primeira abertura, os modelos antigos da chave local
`ead.certificate.templates` são enviados ao endpoint idempotente de
sincronização; a chave local não é apagada e registros já importados não são
sobrescritos.

Cada nova emissão copia para o certificado um snapshot JSON do modelo e cópias
binárias das imagens. Assim, editar um modelo não altera PDFs já emitidos.
Certificados anteriores à migration 15 continuam usando o layout legado.

Para concluir uma aula em vídeo, o aluno clica em **Próximo** abaixo do player; não há exigência de percentual assistido. A duração continua informada como `MM:SS` pelo professor ou administrador e é convertida para segundos no cadastro. Os heartbeats registram a reprodução, mas não concluem a aula. Depois da primeira matrícula, a estrutura de aulas e a exclusão do curso ficam bloqueadas; mudanças estruturais futuras devem usar uma nova versão do curso.

## Verificação

```bash
cd backend
npm run build
npm test -- --runInBand
npm run test:e2e -- --runInBand
npm run test:postgres
npm run test:journey:e2e

cd ../frontend
npm run build
npm test -- --run
```

`test:postgres` cria um banco temporário aleatório, aplica todas as migrations,
confere as restrições da jornada e remove o banco no final. Ele exige permissão
de `CREATE DATABASE` no PostgreSQL configurado e nunca usa `DB_NAME`.
`test:journey:e2e` também inicia a API sobre um banco temporário e percorre
login, matrícula, aulas sequenciais, conclusão concorrente, PDF e validação.

## Rollout

1. Execute `npm run test:postgres` em desenvolvimento.
2. Faça backup do banco de homologação.
3. Identifique as migrations já aplicadas e rode os diagnósticos de duplicidade
   e propriedade descritos no [guia do banco](backend/database/README.md).
4. Aplique todas as migrations pendentes até a 25 em homologação, em ordem
   numérica, interrompendo a sequência em qualquer erro.
5. A migration 8 retorna cursos antigos sem ID e duração cadastrados para
   rascunho. Revise a URL e informe a duração de cada aula antes de republicar.
6. A migration 14 fixa a aprovação dos questionários existentes em 70% e três
   tentativas. Faça o fluxo completo com um curso piloto, incluindo questionário
   e certificado.
7. A migration 15 cria os modelos persistentes e os snapshots imutáveis dos
   certificados; confirme que existe exatamente um modelo padrão.
8. A migration 16 agenda a revalidação de vídeos. Antes de iniciar o backend,
   confira o modo de conexão exigido no [guia de escalabilidade](docs/README_ESCALABILIDADE.md).
9. A migration 17 cria a tabela separada de anexos PDF das aulas (até 6 MiB).
10. As migrations 18 a 22 adicionam as opções do curso, removem o limite de
    tentativas e acrescentam disponibilidade, papel de funcionário e arquivamento.
11. A migração 23 permite excluir contas preservando cursos e aulas. A 24 cria módulos e requer cursos e aulas vazios. A 25 permite escolher a aprovação de 0% a 100% em intervalos de 10 pontos, mantendo 70% como padrão.
12. Só então repita o procedimento em produção.

Mantenha `DB_SYNCHRONIZE=false`: o backend recusa a inicialização com a
sincronização automática habilitada. Use as migrations também em testes.

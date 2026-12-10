# Backend · Minha vacinação

Microsserviço Java 21 + Spring Boot 3 (D14). Somente leitura sobre os registros de vacinação.

## Rodar

```bash
cp ../.env.example ../.env          # ajuste usuário e senha
docker compose -f ../docker-compose.yml up -d
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev   # dev = carrega a base sintética
```

As variáveis do banco (`MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`) são as mesmas do `.env`.

## Fonte dos registros

Por padrão os registros vêm do espelho no banco. Para lê-los de arquivos no formato da RNDS (um `Immunization` por `.json`), sem acesso à RNDS:

```bash
MINHA_VACINACAO_FONTE=fhir MINHA_VACINACAO_FHIR_PASTA=../docs/banco-de-dados/sintetico/exemplos-fhir \
  ./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
```

Pessoas, calendário e unidades continuam vindo do banco; o paciente é achado pelo CPF ou CNS. A pasta é lida na subida e um arquivo inválido impede a aplicação de subir. Só entram registros `completed`. O conversor ainda não lê o estabelecimento (CNES), então esses registros ficam sem unidade.

**Teste da troca de fonte** (docs/20): `servico/FonteFhirNaAplicacaoTest.java` sobe a aplicação com cada fonte e roda o mesmo teste nas duas. Na pessoa 26, a dose de 09/10/2021, lote SIMRZ4010, aparece igual no histórico e no PDF.

```bash
./mvnw "-Dtest=FonteBancoNaAplicacaoTest,FonteFhirNaAplicacaoTest" test   # Tests run: 4, Failures: 0
```

## Login no perfil dev

Enquanto o SSO do Conecta não existe, os perfis `dev` e `test` aceitam um **token falso** que diz qual pessoa sintética está logada:

```bash
curl -H "Authorization: Bearer dev-pessoa-4" http://localhost:8080/v1/eu         # Valentina, mãe do Heitor (5), com gov.br
curl -H "Authorization: Bearer dev-pessoa-4-email" http://localhost:8080/v1/eu   # a mesma pessoa, com e-mail
```

**Modo visitante e "Entrar como":** sem token, `GET /v1/unidades`, `/v1/unidades/{id}`, `/v1/vacinas`, `/v1/ouvidoria` e `/v1/campanhas` (sem `idPessoa`) respondem normalmente (`FiltroAutenticacao.ROTAS_VISITANTE`). `GET /v1/demo/pessoas` (`api.DemoController`, só dev e test) lista as pessoas da demonstração com o token de teste de cada uma. Quem aparece e o resumo ficam em `minha-vacinacao.demo.pessoas` no `application-dev.yml` (e no `application-test.yml`).

**Carteira em PDF (D22) e ouvidoria (D27):** `GET /v1/pessoas/{idPessoa}/carteira.pdf` (`servico.CarteiraPdfService`, PDFBox) e `GET /v1/ouvidoria` (`servico.OuvidoriaService`) são os dois recursos de RF09 e RF23. A ouvidoria é aberta a todos, inclusive sem login. O PDF só responde para login gov.br; com e-mail, 403 `/problemas/login-gov-br-necessario` (`ControleDeAcesso.exigirLoginGovBr`). O PDF é gerado na hora, sem CPF, CNS, CID ou dado do profissional, e não é guardado. O SSO real precisa informar o método de login em `seguranca.ValidadorToken`.

**Comprovante por vacina (D28):** `GET /v1/pessoas/{idPessoa}/vacinas/{idVacina}/comprovante.pdf` usa o mesmo serviço e a mesma regra da carteira, só com as doses registradas daquela vacina; sem dose, 404. `temComprovante` na situação vacinal diz quando há o que baixar. O desenho dos dois PDFs fica em `servico.FolhaPdf`; as marcas do topo vêm de `frontend/src/assets`, copiadas no build (`pom.xml`).

No perfil `dev`, o "hoje" fica fixo em **24/11/2026** (`minha-vacinacao.data-referencia`), a mesma data da base sintética e dos exemplos do contrato.

**CORS:** só as origens em `minha-vacinacao.cors.origens-permitidas` são liberadas (nenhuma por padrão; no `dev`, o Vite em `localhost:5173`). O preflight `OPTIONS` passa sem token.

**Lembretes (D20):** `GET /v1/eu/lembretes` (logada + dependentes, o sino) e `GET /v1/pessoas/{idPessoa}/lembretes` são calculados na hora a partir da situação vacinal (`regra.GeradorLembretes`, sobre o resultado da `CalculadoraSituacaoVacinal`) e das campanhas vigentes. Nada é gravado: as tabelas `lembrete` e `notificacao` não são usadas e não há push. Regras e textos provisórios, a confirmar com a Duda.

A pessoa logada só vê os próprios dados e os dos dependentes (403 para qualquer outra). Fora de `dev`/`test`, nenhum token vale até o SSO real entrar em `seguranca.ValidadorToken`.

## Testes

```bash
./mvnw test
```

- Com o **Docker** rodando, os testes de banco sobem um MySQL 8.4 com Testcontainers.
- Sem Docker, dá para apontar para um MySQL vazio: `TESTE_DB_URL=jdbc:mysql://127.0.0.1:3306/banco_vazio TESTE_DB_USER=... TESTE_DB_PASSWORD=... ./mvnw test`.
- Sem nenhum dos dois, os testes de banco (API, contrato, migrações, repositórios) são **pulados** com um aviso `*** ATENÇÃO ***` no console; os testes de FHIR, da regra e de "somente leitura" rodam sempre.
- Com `CI=true` (GitHub Actions) ou `EXIGIR_BANCO=true`, a falta de banco **quebra** o build em vez de pular. O workflow `.github/workflows/backend.yml` roda a suíte completa com Testcontainers a cada PR.

## Pacotes

| Pacote | Dono (agente) | O que tem |
|---|---|---|
| `dados` | `dados-fhir` | Entidades JPA (`@Immutable`) e repositórios somente leitura |
| `fonte` | `dados-fhir` | `FonteRegistrosVacinacao`, `FonteBancoSintetico`, leitura e validação de `Immunization` (HAPI FHIR) |
| `regra` | `backend-java` | Regra de situação vacinal conforme as fontes oficiais (D19, docs/16) e geração dos lembretes (D20), Java puro |
| `servico`, `api`, `seguranca` | `backend-java` | Serviços, endpoints do contrato, token falso (dev) e controle de acesso |

## Migrações

`src/main/resources/db/migration` (V1 a V3) e `db/dados-sinteticos` (V4, só nos perfis `dev` e `test`) são **geradas** a partir de `docs/banco-de-dados/`:

```bash
python backend/scripts/atualizar_migracoes.py
```

Não edite as migrações nem os `seed-*.sql` à mão: mude o gerador da base e rode de novo.

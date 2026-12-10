# 20 · Teste de troca de fonte: banco sintético e FHIR R4

> Criado em 10/12/2026, por Duda. Os testes descritos aqui estão em `backend/src/test/java/br/recife/conectasaude/vacinacao/servico/FonteFhirNaAplicacaoTest.java`.

## Objetivo

O teste prova que a caderneta mostra a mesma dose lendo de duas fontes diferentes: o banco sintético (MySQL) e arquivos `Immunization` em FHIR R4 no formato da RNDS. A troca é feita só pela configuração do backend, sem mudar o frontend nem o contrato da API (`contrato/openapi.yaml`).

Isso mostra que o módulo está pronto para receber dados da RNDS: quando a integração real existir, basta uma nova fonte que entregue os mesmos registros.

Código de referência: `backend/src/test/java/br/recife/conectasaude/vacinacao/servico/FonteFhirNaAplicacaoTest.java` (a classe base e as duas classes de teste ficam neste mesmo arquivo).

## Arquitetura da troca de fonte

Todo o backend lê registros de vacinação por uma única interface, `FonteRegistrosVacinacao`, com um só método: `buscarPorPessoa`. Ele devolve uma lista de `RegistroVacinacao`, do mais recente para o mais antigo. Serviços, controllers e frontend não sabem de onde veio o dado.

A propriedade `minha-vacinacao.fonte` (em `application.yml`, ou a variável `MINHA_VACINACAO_FONTE`) escolhe qual implementação o Spring ativa, via `@ConditionalOnProperty`. Só uma fica ativa por vez.

| Fonte | Valor | De onde lê | Observações |
| --- | --- | --- | --- |
| `FonteBancoSintetico` | `banco` (padrão, também quando a propriedade falta) | Tabela espelho `registro_vacinacao` no MySQL, com a base sintética no formato da RNDS | Busca a pessoa por CPF ou CNS. Não lê a caderneta simulada |
| `FonteFhirLocal` | `fhir` | Pasta em `minha-vacinacao.fhir.pasta`, um `Immunization` por arquivo `.json` | Lê a pasta uma vez, na subida. Valida cada arquivo com o `ValidadorImmunization` e converte com o `ConversorImmunization` (HAPI FHIR). Só entra registro `completed`. Arquivo inválido ou identificador repetido impede a aplicação de subir |
| `FonteRnds` (prevista) | `rnds` | API da RNDS | Ainda não existe (ver Próximos passos) |

A ligação do registro com a dose do calendário (`idDose`) é feita depois, no serviço, então funciona igual para as duas fontes. Tudo é somente leitura: a interface não tem método para criar ou alterar registro.

## O teste passo a passo

São 4 testes de integração em 2 classes. Cada classe sobe a aplicação Spring inteira com uma fonte diferente e roda o mesmo teste compartilhado, herdado da classe base `CadernetaComFonteConfigurada`.

| Classe | Configuração | Testes | O que confere |
| --- | --- | --- | --- |
| `FonteBancoNaAplicacaoTest` | `minha-vacinacao.fonte=banco` | `usaEspelhoDoBanco` + teste compartilhado | A fonte ativa é `FonteBancoSintetico` |
| `FonteFhirNaAplicacaoTest` | `minha-vacinacao.fonte=fhir` e `minha-vacinacao.fhir.pasta=../docs/banco-de-dados/sintetico/exemplos-fhir` | `registroDoArquivoChegaNaRespostaComADoseResolvida` + teste compartilhado | A fonte ativa é `FonteFhirLocal`, e a pessoa 26 tem exatamente um registro, `SIM-RIA-000324`, ligado à dose 32 do calendário |

### Preparação (classe `BancoDeTeste`)

1. Sobe um MySQL 8.4 temporário com Testcontainers (precisa do Docker aberto).
2. Roda as migrações Flyway V1 a V4 no perfil `test`, incluindo a base sintética.
3. Sem Docker, usa um MySQL vazio indicado em `TESTE_DB_URL`, `TESTE_DB_USER` e `TESTE_DB_PASSWORD`. Sem nenhum dos dois, os testes são pulados com um aviso `*** ATENÇÃO ***`. Com `CI=true` ou `EXIGIR_BANCO=true`, a falta de banco quebra o build.

### Teste compartilhado: `mesmaCadernetaExibeDoseSinteticaPelosMesmosEndpoints`

1. Usa o token falso do perfil dev/test: `Authorization: Bearer dev-pessoa-26` (pessoa sintética 26, login gov.br).
2. Chama `GET /v1/pessoas/26/registros` pelo MockMvc e espera status 200 e JSON.
3. Procura no campo `registros` a dose com `id` igual a `SIM-RIA-000324` e confere: `idDose` = 32, `dataAplicacao` = 2021-10-09 e `lote` = SIMRZ4010.
4. Chama `GET /v1/pessoas/26/carteira.pdf` e espera status 200 e `application/pdf`.
5. Extrai o texto do PDF com PDFBox (`TextoPdf`, o mesmo helper dos testes da API) e confere que aparecem "09/10/2021" e "SIMRZ4010". O identificador `SIM-RIA-000324` não aparece no PDF, por isso não é conferido ali.

Como o mesmo teste passa com as duas fontes, fica provado que histórico e PDF independem da origem do dado.

## Como rodar

Com o Docker aberto, na pasta `backend`:

```bash
./mvnw "-Dtest=FonteBancoNaAplicacaoTest,FonteFhirNaAplicacaoTest" test
```

Resultado esperado: `Tests run: 4, Failures: 0, Errors: 0, Skipped: 0`. Se aparecer `Skipped: 4`, o Docker não estava rodando.

Para ver a troca na aplicação de verdade (perfil dev):

```bash
# Fonte banco (padrão)
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev

# Fonte FHIR
MINHA_VACINACAO_FONTE=fhir MINHA_VACINACAO_FHIR_PASTA=../docs/banco-de-dados/sintetico/exemplos-fhir \
  ./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
```

Nas duas, abra a caderneta da pessoa 26: a dose de 09/10/2021, lote SIMRZ4010, aparece no histórico e no PDF.

## Limitações conhecidas

- **Unidade (CNES) vazia na fonte FHIR.** O `ConversorImmunization` ainda devolve `null` no campo do estabelecimento, então o teste não compara a unidade.
- **Caminho relativo da pasta FHIR.** `../docs/...` só funciona rodando a partir de `backend/`. Rodando como `.jar` de outra pasta, use o caminho absoluto.
- **Recorte sintético pequeno.** A pasta tem 3 arquivos (`SIM-RIA-000006`, `SIM-RIA-000011`, `SIM-RIA-000324`), e o teste de integração confere uma pessoa (26) e uma dose.
- **Sem RNDS real.** Os arquivos imitam o formato da RNDS, mas não há chamada à API da RNDS nem autenticação com certificado.
- **Arquivo inválido impede a subida.** Por decisão de projeto, a `FonteFhirLocal` lê a pasta uma vez, na subida, e para a aplicação se um arquivo for inválido. Isso ainda não tem teste de integração.
- **O teste roda a aplicação dentro do teste** (MockMvc), sem servidor HTTP nem frontend.

## Próximos passos rumo à RNDS

1. **Mapear a unidade (CNES) no conversor.** Ler o estabelecimento do `Immunization` no `ConversorImmunization` e adicionar a checagem da unidade ao teste compartilhado.
2. **Cobrir mais pessoas e doses.** Incluir no teste os outros arquivos da pasta e casos de erro: arquivo inválido, pessoa sem registros, registro `not-done` ou `entered-in-error` (que não contam como dose tomada).
3. **Criar a `FonteRnds`.** Uma nova classe que implementa `FonteRegistrosVacinacao`, busca `Immunization` na API da RNDS e reaproveita o mesmo `ConversorImmunization`. Ativar com `@ConditionalOnProperty(name = "minha-vacinacao.fonte", havingValue = "rnds")`. Antes, confirmar se a RNDS oferece consulta de `Immunization` para o Conecta ([19](19-documentacao-tecnica.md), seção 6.2).
4. **Autenticação e homologação.** Credenciamento da SESAU na RNDS, certificado digital e ambiente de homologação antes de produção.
5. **Rodar o mesmo teste contra a nova fonte.** Criar `FonteRndsNaAplicacaoTest` estendendo `CadernetaComFonteConfigurada`, com a RNDS simulada (por exemplo, um servidor HTTP falso no teste).

Regras que valem para qualquer fonte nova: somente leitura, sempre dados sintéticos nos testes, nunca ler nem mostrar CID, e mensagens de erro citam o arquivo ou o registro, nunca o paciente. Dúvidas de regra de negócio vão para a Duda.

# 19 · Documentação técnica: como o repositório funciona e próximos passos (FHIR e RNDS)

> Criado em 10/12/2026, a pedido da Duda. Responde três perguntas: **como está funcionando** o que há no repositório, **como isso ajuda** a solução e **quais são os próximos passos** para integrar com FHIR e com a RNDS. Descreve o `main` de 29/11/2026 (commit `86b417b`, contrato 0.13.0) mais o teste de troca de fonte do [20](20-teste-troca-de-fonte.md).

## 1. Resumo em 1 minuto

- O repositório tem **o módulo inteiro funcionando com dados sintéticos**: banco no formato da RNDS, API Java que calcula a situação de cada dose, e o front web (que abre dentro do Conecta Recife) consumindo essa API.
- A **leitura de FHIR já existe**: o backend lê `Immunization` (o recurso FHIR que a RNDS usa para vacina aplicada) com HAPI FHIR, valida e converte para o mesmo registro que a regra usa. Hoje isso roda a partir de uma pasta de arquivos JSON.
- A troca para a fonte real está isolada em **um ponto do código** (`FonteRegistrosVacinacao`). Um teste de integração prova isso: a mesma caderneta, pelos mesmos endpoints, sai igual lendo do banco ou de FHIR ([20](20-teste-troca-de-fonte.md)). Ligar na RNDS (ou na iPES) é escrever uma classe nova que busca os `Immunization` na rede e reaproveita o conversor que já existe. A regra, a API e o front não mudam.
- O que trava não é código: é **acesso**. A RNDS exige credenciamento no DATASUS, certificado ICP-Brasil e homologação. E **não confirmamos** que a RNDS ofereça a um app municipal uma consulta do histórico vacinal do cidadão (seção 6.2).
- Demo pública (só dados sintéticos): <https://minha-vacinacao-recife.netlify.app>.

## 2. Como está funcionando

### 2.1 Arquitetura

```
App Conecta Recife
  └─ webview: "Minha vacinação" (React + TypeScript)          frontend/
        │  HTTPS + token do Conecta (hoje: token de teste)
        ▼
  API REST (Spring Boot, Java 21)  ← contrato/openapi.yaml   backend/
        │
        ├─ regra de situação vacinal (regra/)
        │      usa só ──► FonteRegistrosVacinacao (fonte/)   ← ponto de troca da fonte
        │                    ├─ FonteBancoSintetico  (padrão: tabela registro_vacinacao)
        │                    ├─ FonteFhirLocal       (pasta com Immunization .json)
        │                    └─ [a fazer] FonteRnds / FonteIpes
        ▼
  MySQL 8: calendário, terminologias RNDS, unidades reais do Recife (Flyway)
```

Decisões: D14 (microsserviço Java + OpenAPI), D15 (web dentro do app com o login do Conecta), D13 (base sintética no formato da RNDS). Detalhes em [08](08-decisoes.md) e [14](14-integracao-conecta-recife.md).

### 2.2 Pastas

| Pasta | O que tem |
|---|---|
| `contrato/openapi.yaml` | Contrato da API, **fonte de verdade** de backend e frontend (15 rotas, todas `GET`, versão 0.13.0; histórico em [contrato-changelog](contrato-changelog.md)) |
| `backend/` | Microsserviço Spring Boot 3.5, HAPI FHIR 8.12 (R4), Flyway, MySQL |
| `frontend/` | React 19 + Vite. Tipos gerados do contrato, modo demonstração sem backend |
| `docs/banco-de-dados/` | `schema.sql`, seeds e o **gerador** da base sintética (Python, semente fixa) |
| `docs/banco-de-dados/sintetico/exemplos-fhir/` | 3 `Immunization` em JSON tirados da base sintética |
| `.github/workflows/` | CI do backend (`./mvnw test`) e do frontend (checagens + e2e) |

### 2.3 Backend, por pacote

| Pacote | Papel |
|---|---|
| `api/` | Controllers REST e tradução de erros. Só `GET`: o módulo é **somente leitura** (RNF05) |
| `seguranca/` | Filtro de autenticação. `ValidadorToken` é o **único ponto a trocar** quando o SSO do Conecta for definido. Hoje: token de teste `dev-pessoa-<id>` |
| `servico/` | Orquestra as consultas: situação vacinal, lembretes, carteira e comprovante em PDF, ouvidoria |
| `regra/` | O núcleo: `CalculadoraSituacaoVacinal` decide **atrasada / já pode tomar / em dia / próximas** por dose, seguindo o PNI ([16](16-regra-situacao-vacinal.md), [18](18-pesquisa-regras-ministerio.md)). Também trata equivalências (tetra viral = SCR D2 + varicela D1), elegibilidade de campanha e lembretes |
| `fonte/` | De onde vêm os registros de vacinação (seção 3) |
| `dados/` | Entidades JPA e repositórios **somente leitura** (há teste que garante isso) |

Migrações Flyway: V1 schema, V2 terminologias RNDS, V3 catálogo e calendário. A base sintética (V4) só entra nos perfis `dev` e `test`. No perfil `dev`, o "hoje" fica fixo em 24/11/2026, para bater com os exemplos do contrato.

### 2.4 Frontend

Telas: entrada da demonstração, home do Conecta simulada, início com a carteira, Minha vacinação em 4 abas, detalhe da vacina, histórico, mapa das 130 unidades reais, unidade, lembretes, atualizar caderneta e ouvidoria. A lista com as rotas está no [README do front](../frontend/README.md#telas). O modo demonstração usa respostas **reais da API** capturadas da base sintética (`npm run gerar:demo`), então a demo mostra o que o backend calcula.

### 2.5 Testes e qualidade

- Backend: 163 testes (JUnit 5 + Testcontainers com MySQL 8.4; suíte completa rodada em 10/12/2026, 0 falhas). Cobrem a regra, a leitura de FHIR, a troca de fonte, o contrato (as respostas batem com o `openapi.yaml`), as migrações e os repositórios somente leitura.
- Frontend: `npm run checar` roda tipos, lint, checagem de textos (nunca "não posso tomar", nada de CID/CPF/CNS), Vitest e Playwright em tela de celular com axe (WCAG 2 AA).
- `npm run capturar:telas` gera screenshots de todas as telas e um screencast, a partir do build de demonstração.

### 2.6 Rodar

Ver [README](../README.md): `docker compose up -d` (MySQL) e `./mvnw spring-boot:run -Dspring-boot.run.profiles=dev` no backend; `npm run dev` (com a API) ou `npm run dev:demo` (sem backend) no frontend.

## 3. A camada FHIR que já existe

Tudo em `backend/src/main/java/.../fonte/`:

| Classe | O que faz |
|---|---|
| `FonteRegistrosVacinacao` | Interface com um método só: `buscarPorPessoa(cpf ou cns)`. É **a única porta de entrada** dos registros; a regra não sabe de onde eles vêm |
| `ConversorImmunization` | Lê o JSON de um `Immunization` (perfil RIA rotina) com HAPI FHIR e converte em `RegistroVacinacao`: vacina (`BRImunobiologico`), dose (`doseNumber`), estratégia (extensão `BREstrategiaVacinacao`), data, lote, fabricante, via, local, transcrição (`primarySource`). **Não lê** profissional nem CID (RNF04) |
| `ValidadorImmunization` | Valida o recurso contra o **FHIR R4 base**. Os perfis da RNDS ainda não estão carregados (seção 5, passo 2) |
| `FonteFhirLocal` | Lê uma pasta com um `Immunization` por arquivo. Arquivo inválido impede a API de subir, porque um registro ignorado viraria dose "faltando". Só entram registros `completed` |
| `FonteBancoSintetico` | Padrão: lê o espelho `registro_vacinacao` |

A fonte é escolhida por configuração, sem recompilar:

```yaml
minha-vacinacao:
  fonte: fhir                 # banco (padrão) | fhir
  fhir:
    pasta: /caminho/com/immunizations
```

Testes que provam a ligação:

- `ExemplosFhirTest`: os 3 JSON viram, campo a campo, o mesmo registro do CSV da base sintética.
- `FonteFhirLocalTest`: leitura da pasta, registros `completed`, arquivo inválido e identificador repetido.
- **Teste de troca de fonte** (`servico/FonteFhirNaAplicacaoTest.java`, detalhes no [20](20-teste-troca-de-fonte.md)): a classe base `CadernetaComFonteConfigurada` tem um teste compartilhado, herdado por `FonteBancoNaAplicacaoTest` (`fonte=banco`) e `FonteFhirNaAplicacaoTest` (`fonte=fhir`). Com cada fonte, a aplicação inteira sobe e a pessoa 26 mostra a mesma dose (`SIM-RIA-000324`: dose 32, 09/10/2021, lote SIMRZ4010) em `GET /v1/pessoas/26/registros` e no PDF da carteira. São 4 testes.

Limitação: o `ConversorImmunization` ainda não lê o estabelecimento (CNES), então registros vindos de FHIR ficam sem unidade.

O mapeamento campo a campo RNDS → banco está no [11](11-modelo-rnds-e-base-sintetica.md#mapeamento-rnds--banco).

## 4. Como isso ajuda a solução

1. **Calcula o que o Meu SUS Digital não mostra.** O cidadão já pode ver as doses registradas, mas não "o que está atrasado e o que já pode tomar". Essa é a regra do pacote `regra/`, feita sobre o calendário oficial do PNI e testada.
2. **Fala a língua da RNDS desde já.** Códigos de vacina, dose, estratégia, via, local e fabricante são os oficiais, e a entrada é `Immunization` FHIR. Quando o acesso sair, não há tradução de formato a inventar: a mudança é só de onde buscar.
3. **A troca da fonte é local.** Um ponto para os dados (`FonteRegistrosVacinacao`) e um para o login (`ValidadorToken`). Para a Emprel avaliar, o contrato OpenAPI descreve tudo o que o app consome.
4. **Somente leitura e sem dado sensível.** Não grava nem altera dose, não lê CID nem profissional. Isso reduz o risco LGPD e facilita a autorização.
5. **Mostra o sub-registro.** A base simula dose tomada e não registrada, o que sustenta o aviso "tem dose no cartão físico que não aparece aqui?" e o fluxo de atualizar a caderneta.

## 5. Próximos passos: FHIR

Coisas que dá para fazer **sem acesso à RNDS**:

1. **Ler a unidade (CNES) no conversor** e incluir a unidade no teste compartilhado de troca de fonte.
2. **Carregar os perfis oficiais da RNDS no validador.** Hoje `ValidadorImmunization` valida só o R4 base: perfil desconhecido não é erro, e código de sistema desconhecido vira aviso. O passo é baixar os StructureDefinitions e CodeSystems da RNDS (o guia aponta o projeto da RNDS no Simplifier; o pacote do RIA **não foi confirmado**) e incluí-los na `ValidationSupportChain`.
3. **Completar os exemplos.** Os 3 JSON não têm as extensões de grupo de atendimento e de condição maternal, e a URL do perfil não foi confirmada ([11](11-modelo-rnds-e-base-sintetica.md#exemplos-fhir)). Gerar todos os registros sintéticos como `Immunization` (o gerador já tem os dados) e rodar a API com `fonte: fhir` sobre a base inteira, não só sobre 3 arquivos. No teste de troca de fonte, cobrir mais pessoas e os casos de erro (arquivo inválido, pessoa sem registros, `not-done`, `entered-in-error`).
4. **Tratar o que vem da rede e não vem do banco:** `Bundle` com paginação (`link.next`), registros `entered-in-error` que substituem outros, o mesmo registro vindo duas vezes e o paciente identificado por CPF **ou** CNS (o código já aceita os dois).
5. **Cache curto, não cópia.** O [14](14-integracao-conecta-recife.md) recomenda não guardar cópia permanente dos registros oficiais: consultar na fonte e manter só cache de minutos, por pessoa.

## 6. Próximos passos: RNDS

### 6.1 O que o guia oficial confirma

Fonte: [guia da RNDS](https://rnds-guia.saude.gov.br/) (páginas [passo a passo](https://rnds-guia.saude.gov.br/docs/passo-a-passo/), [ambientes](https://rnds-guia.saude.gov.br/docs/rnds/ambientes/), [autenticação](https://rnds-guia.saude.gov.br/docs/publico-alvo/ti/autenticacao/), [certificado](https://rnds-guia.saude.gov.br/docs/publico-alvo/gestor/certificado/), [portal](https://rnds-guia.saude.gov.br/docs/publico-alvo/gestor/portal/), lidas em 10/12/2026).

- **Quem pede:** o **gestor** (no nosso caso, SESAU/Emprel), no [Portal de Serviços do DATASUS](https://servicos-datasus.saude.gov.br/), serviço RNDS → "Solicitar acesso", com login gov.br.
- **Certificado:** e-CPF ou e-CNPJ **ICP-Brasil**, tipo A1 (o guia também cita A3). O certificado informado na solicitação é o mesmo usado na autenticação.
- **Duas fases:** primeiro acesso à **homologação** (o DATASUS devolve um "identificador do solicitante"; o integrador constrói e homologa o conector) e depois o pedido de **produção**.
- **Autenticação:** o sistema pede um token ao servidor de autenticação (homologação `ehr-auth-hmg.saude.gov.br`, produção `ehr-auth.saude.gov.br`) usando o certificado. O token vale 30 minutos e deve ser reaproveitado.
- **Chamadas:** vão para o servidor de serviços (homologação `ehr-services.hmg.saude.gov.br`; em produção há um por estado), com os cabeçalhos `X-Authorization-Server: Bearer <token>` e `Authorization: <CNS de um profissional do estabelecimento>`.

### 6.2 O que **não** está confirmado (e decide o caminho)

- **Consultar o histórico do cidadão.** O guia descreve o conector como **envio** de registros (por exemplo, resultado de exame). A página do RIA (registro de vacina) estava bloqueada (HTTP 403) quando a consultamos, e não achamos uma operação documentada para um app municipal **ler** os `Immunization` de uma pessoa. O [14](14-integracao-conecta-recife.md) já registrava isso como desconhecido. **Esta é a pergunta nº 1 para a Emprel/SESAU.**
- O exigido em `Authorization` (CNS de um profissional) indica que a RNDS foi feita para **estabelecimentos de saúde**, não para apps do cidadão. Um módulo do Conecta lendo a RNDS em nome do cidadão provavelmente precisa de outro tipo de acordo. O precedente é o Minha Saúde Conectada ([14](14-integracao-conecta-recife.md)).

### 6.3 Caminhos, do mais provável para o menos

| Caminho | O que precisa | Mudança no código |
|---|---|---|
| **iPES / HCE-Recife** (barramento FHIR que já alimenta o Minha Saúde Conectada) | Saber se ela já recebe as imunizações da RNDS e se expõe `Immunization` para leitura | Nova `FonteIpes` com o mesmo `ConversorImmunization` |
| **RNDS direta**, se houver operação de consulta | Credenciamento no DATASUS, certificado ICP-Brasil, homologação, produção | Nova `FonteRnds`: token com certificado, cache do token de 30 min, busca por paciente, `Bundle` → conversor |
| **Espelho atualizado pela SESAU** (importação periódica) | Arquivo ou carga vinda da SESAU no formato RIA | A importação já tem tabelas (`fonte_dados`, `importacao_dados`); a API continua com `FonteBancoSintetico` |

### 6.4 Ordem sugerida

1. **Perguntar à Emprel/SESAU, via Ivo:** a iPES já recebe as imunizações da RNDS e permite leitura? A RNDS tem uma operação de consulta de `Immunization` para o Conecta? Existe ambiente de homologação em que possamos validar os nossos JSON? (Essas perguntas já estão nas [dúvidas para a COP](duvidas-alinhamento-cop.md).)
2. Enquanto isso, fazer os passos 1 a 4 da seção 5 (CNES, perfis, base inteira em FHIR, `Bundle`).
3. Com a resposta, escrever a fonte nova (`FonteIpes` ou `FonteRnds`) atrás da interface que já existe, ligada por configuração (`minha-vacinacao.fonte`). O teste dela estende `CadernetaComFonteConfigurada`, com a fonte simulada por um servidor HTTP falso: se o teste compartilhado passar, histórico e PDF continuam iguais.
4. Trocar o `ValidadorToken` pelo SSO real do Conecta. O token precisa dizer o método de login (gov.br ou e-mail), por causa da D22.
5. Homologação → produção, sempre começando pela homologação.

## 7. Riscos

| Risco | Efeito | Mitigação |
|---|---|---|
| Não existir consulta de histórico para app municipal na RNDS | Não há fonte real | Perguntar pela iPES primeiro; espelho via SESAU como plano B |
| Autorização demorada (na Covid, demorou) | Piloto continua com dados sintéticos | A base sintética já está no formato da RNDS (D13) |
| Perfis da RNDS diferentes dos nossos exemplos | Registros reais rejeitados na subida | Validar com os perfis oficiais antes (seção 5, passo 2) |
| Registro sem de-para (vacina/dose fora do calendário) | Dose não aparece no lugar certo | Já previsto: fica com `id_dose_esquema = NULL`; falta definir como mostrar ([dúvidas](duvidas-alinhamento-cop.md)) |

package br.recife.conectasaude.vacinacao.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.recife.conectasaude.vacinacao.BancoDeTeste;
import br.recife.conectasaude.vacinacao.dados.Pessoa;
import br.recife.conectasaude.vacinacao.dados.PessoaRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Autenticação (token falso do perfil test), autorização, erros e privacidade dos logs. */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class ApiTest extends BancoDeTeste {

    @Autowired
    private org.springframework.jdbc.core.JdbcTemplate jdbc;

    @Autowired MockMvc mvc;
    @Autowired PessoaRepository pessoas;

    static MockHttpServletRequestBuilder comToken(MockHttpServletRequestBuilder req, int idPessoa) {
        return req.header("Authorization", "Bearer dev-pessoa-" + idPessoa);
    }

    @Test
    void semTokenOuComTokenInvalidoDa401() throws Exception {
        mvc.perform(get("/v1/eu")).andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.title").value("Não autenticado"));
        mvc.perform(get("/v1/eu").header("Authorization", "Bearer token-qualquer")).andExpect(status().isUnauthorized());
        mvc.perform(get("/v1/eu").header("Authorization", "dev-pessoa-4")).andExpect(status().isUnauthorized());
    }

    @Test
    void euTrazAPessoaLogadaEOsDependentes() throws Exception {
        mvc.perform(comToken(get("/v1/eu"), 4)).andExpect(status().isOk())
                .andExpect(jsonPath("$.pessoa.id").value(4))
                .andExpect(jsonPath("$.dependentes[0].pessoa.id").value(5))
                .andExpect(jsonPath("$.dependentes[0].parentesco").value("MAE"))
                .andExpect(jsonPath("$.pessoa.cpf").doesNotExist())
                .andExpect(jsonPath("$.pessoa.cns").doesNotExist());
    }

    @Test
    void responsavelVeOsPropriosDadosEOsDoDependente() throws Exception {
        mvc.perform(comToken(get("/v1/pessoas/4/situacao-vacinal"), 4)).andExpect(status().isOk());
        mvc.perform(comToken(get("/v1/pessoas/5/situacao-vacinal"), 4)).andExpect(status().isOk());
        mvc.perform(comToken(get("/v1/pessoas/5/registros"), 4)).andExpect(status().isOk());
        mvc.perform(comToken(get("/v1/pessoas/5/doses/11"), 4)).andExpect(status().isOk());
    }

    @Test
    void naoVeDadosDeQuemNaoEDependente() throws Exception {
        // Valentina (4) não é responsável pelo Bernardo (48) nem pela Cecília (1).
        mvc.perform(comToken(get("/v1/pessoas/48/situacao-vacinal"), 4)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.title").value("Sem acesso"));
        mvc.perform(comToken(get("/v1/pessoas/1/registros"), 4)).andExpect(status().isForbidden());
        mvc.perform(comToken(get("/v1/pessoas/48/doses/20"), 4)).andExpect(status().isForbidden());
        mvc.perform(comToken(get("/v1/campanhas?idPessoa=48"), 4)).andExpect(status().isForbidden());
        // O dependente não vê os dados do responsável.
        mvc.perform(comToken(get("/v1/pessoas/4/situacao-vacinal"), 5)).andExpect(status().isForbidden());
        // Pessoa inexistente também é 403 (não revela se existe).
        mvc.perform(comToken(get("/v1/pessoas/99999/situacao-vacinal"), 4)).andExpect(status().isForbidden());
    }

    @Test
    void doseOuUnidadeInexistenteDa404() throws Exception {
        mvc.perform(comToken(get("/v1/pessoas/5/doses/99999"), 4)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("Não encontrado"));
        mvc.perform(comToken(get("/v1/unidades/99999"), 4)).andExpect(status().isNotFound());
    }

    @Test
    void doseForaDaIdadeNaoTemDetalhe() throws Exception {
        // Pessoa 95 (dependente da 94): Meningo C D1 e D2 (doses 19 e 20) estão em dosesForaDaIdade
        mvc.perform(comToken(get("/v1/pessoas/95/situacao-vacinal"), 94)).andExpect(status().isOk())
                .andExpect(jsonPath("$.dosesForaDaIdade[?(@.idDose == 19)]").exists());
        mvc.perform(comToken(get("/v1/pessoas/95/doses/19"), 94)).andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"));
        // Mas o acompanhamento consolidado da vacina (SCR-06) abre sem 404, em PRAZO_ENCERRADO
        mvc.perform(comToken(get("/v1/pessoas/95/vacinas/7"), 94)).andExpect(status().isOk())
                .andExpect(jsonPath("$.statusAba").value("ATRASADA"))
                .andExpect(jsonPath("$.subsecaoAtrasada").value("PRAZO_ENCERRADO"))
                .andExpect(jsonPath("$.podeVerOndeTomar").value(false))
                .andExpect(jsonPath("$.protocolo.length()").value(2));
    }

    @Test
    void baseNaoTrazEstoqueDeVacina() throws Exception {
        mvc.perform(get("/v1/unidades?vacina=4")).andExpect(status().isOk())
                .andExpect(jsonPath("$.unidades.length()").value(131))
                .andExpect(jsonPath("$.unidades[*].disponibilidadeVacina")
                        .value(org.hamcrest.Matchers.everyItem(org.hamcrest.Matchers.is("SEM_INFORMACAO"))));
        mvc.perform(get("/v1/unidades/9")).andExpect(jsonPath("$.vacinas.length()").value(0));
    }

    /** A API continua pronta para o estoque que a Prefeitura vier a informar (RF13). */
    @Test
    @org.springframework.transaction.annotation.Transactional
    void estoqueInformadoChegaNaApi() throws Exception {
        jdbc.update("INSERT INTO unidade_vacina (id_unidade, id_vacina, disponibilidade, observacao, data_atualizacao) "
                + "VALUES (9, 4, 'DISPONIVEL', 'Informado pela unidade.', '2026-11-20 08:00:00')");
        mvc.perform(get("/v1/unidades?vacina=4&somenteDisponiveis=true&lat=-8.12&lng=-34.93"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unidades[*].id").value(org.hamcrest.Matchers.contains(9)))
                .andExpect(jsonPath("$.unidades[0].observacaoDisponibilidade").value("Informado pela unidade."))
                .andExpect(jsonPath("$.unidades[0].telefone").isNotEmpty())
                .andExpect(jsonPath("$.unidades[0].horarioFuncionamento").isNotEmpty());
        mvc.perform(get("/v1/unidades/9")).andExpect(jsonPath("$.vacinas[0].disponibilidade").value("DISPONIVEL"));
    }

    @Test
    void registrosFiltradosPorVacina() throws Exception {
        mvc.perform(comToken(get("/v1/pessoas/5/registros?vacina=5"), 4))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.registros.length()").value(1))
                .andExpect(jsonPath("$.registros[0].vacina.id").value(5));
    }

    @Test
    void soVacinaComDoseRegistradaTemComprovante() throws Exception {
        mvc.perform(comToken(get("/v1/pessoas/5/situacao-vacinal"), 4)).andExpect(status().isOk())
                .andExpect(jsonPath("$.vacinas[?(@.vacina.id == 5)].temComprovante")
                        .value(org.hamcrest.Matchers.contains(true)))
                .andExpect(jsonPath("$.vacinas[?(@.vacina.id == 7)].temComprovante")
                        .value(org.hamcrest.Matchers.contains(false)));
    }

    @Test
    void comprovanteTrazSoAsDosesDaVacina() throws Exception {
        String caminho = "/v1/pessoas/5/vacinas/5/comprovante.pdf";
        byte[] pdf = mvc.perform(comToken(get(caminho), 4))
                .andExpect(status().isOk())
                .andExpect(content().contentType("application/pdf"))
                .andExpect(header().string("Content-Disposition",
                        "attachment; filename=\"comprovante-vacina-5-5.pdf\""))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andReturn().getResponse().getContentAsByteArray();
        String texto = textoDoPdf(pdf);
        Pessoa p = pessoas.findById(5).orElseThrow();
        assertThat(texto).contains("Comprovante de vacina", "Rotavírus", p.getNome(), "Meu SUS Digital", "sintéticos")
                .doesNotContain("BCG", "Penta");
        assertThat(texto).doesNotContainPattern("\\b(CPF|CNS|CID)\\b");
        // Sem dose registrada não há comprovante
        mvc.perform(comToken(get("/v1/pessoas/5/vacinas/7/comprovante.pdf"), 4)).andExpect(status().isNotFound());
        // Mesmas travas da carteira: login gov.br, vínculo e token
        mvc.perform(comTokenEmail(get(caminho), 4)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.type").value("/problemas/login-gov-br-necessario"));
        mvc.perform(comToken(get("/v1/pessoas/48/vacinas/5/comprovante.pdf"), 4)).andExpect(status().isForbidden());
        mvc.perform(get(caminho)).andExpect(status().isUnauthorized());
    }

    @Test
    void lembretesSemTokenDa401() throws Exception {
        mvc.perform(get("/v1/eu/lembretes")).andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"));
        mvc.perform(get("/v1/eu/lembretes").header("Authorization", "Bearer token-qualquer"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/v1/pessoas/5/lembretes")).andExpect(status().isUnauthorized());
    }

    @Test
    void lembretesSoDaPropriaPessoaEDosDependentes() throws Exception {
        mvc.perform(comToken(get("/v1/pessoas/4/lembretes"), 4)).andExpect(status().isOk())
                .andExpect(jsonPath("$.pessoas.length()").value(1))
                .andExpect(jsonPath("$.pessoas[0].pessoa.id").value(4));
        mvc.perform(comToken(get("/v1/pessoas/5/lembretes"), 4)).andExpect(status().isOk())
                .andExpect(jsonPath("$.pessoas[0].pessoa.id").value(5))
                .andExpect(jsonPath("$.lembretes[?(@.pessoa.id != 5)]").isEmpty());
        // /v1/eu/lembretes: a logada e os dependentes dela, e mais ninguém
        mvc.perform(comToken(get("/v1/eu/lembretes"), 4)).andExpect(status().isOk())
                .andExpect(jsonPath("$.pessoas[*].pessoa.id").value(org.hamcrest.Matchers.contains(4, 5)))
                .andExpect(jsonPath("$.lembretes[?(@.pessoa.id != 4 && @.pessoa.id != 5)]").isEmpty())
                .andExpect(jsonPath("$.pessoas[0].pessoa.cpf").doesNotExist())
                .andExpect(jsonPath("$.pessoas[0].pessoa.cns").doesNotExist());
        // Valentina (4) não é responsável pelo Bernardo (48); o dependente não vê o responsável
        mvc.perform(comToken(get("/v1/pessoas/48/lembretes"), 4)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.title").value("Sem acesso"));
        mvc.perform(comToken(get("/v1/pessoas/4/lembretes"), 5)).andExpect(status().isForbidden());
        mvc.perform(comToken(get("/v1/pessoas/99999/lembretes"), 4)).andExpect(status().isForbidden());
        // O dependente logado só vê os próprios lembretes
        mvc.perform(comToken(get("/v1/eu/lembretes"), 5)).andExpect(status().isOk())
                .andExpect(jsonPath("$.pessoas[*].pessoa.id").value(org.hamcrest.Matchers.contains(5)));
    }

    @Test
    void lembretesDePessoaInexistenteDa404() throws Exception {
        // Token de uma pessoa que não existe na base, pedindo os próprios lembretes
        mvc.perform(comToken(get("/v1/pessoas/99999/lembretes"), 99999)).andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.title").value("Não encontrado"));
    }

    @Test
    void lembretesNaoTemEndpointDeEscrita() throws Exception {
        int s1 = mvc.perform(comToken(post("/v1/eu/lembretes"), 4)).andReturn().getResponse().getStatus();
        int s2 = mvc.perform(comToken(post("/v1/pessoas/5/lembretes"), 4)).andReturn().getResponse().getStatus();
        assertThat(s1).isIn(404, 405);
        assertThat(s2).isIn(404, 405);
    }

    @Test
    void corsLiberaSoAOrigemConfigurada() throws Exception {
        String front = "http://localhost:5173";
        mvc.perform(options("/v1/eu").header("Origin", front)
                        .header("Access-Control-Request-Method", "GET")
                        .header("Access-Control-Request-Headers", "authorization"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", front));
        mvc.perform(options("/v1/eu").header("Origin", "https://outro-site.example")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isForbidden());
        // O 401 também leva o cabeçalho CORS, para o front conseguir ler o erro
        mvc.perform(get("/v1/eu").header("Origin", front)).andExpect(status().isUnauthorized())
                .andExpect(header().string("Access-Control-Allow-Origin", front));
        mvc.perform(comToken(get("/v1/eu"), 4).header("Origin", front)).andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", front));
    }

    static MockHttpServletRequestBuilder comTokenEmail(MockHttpServletRequestBuilder req, int idPessoa) {
        return req.header("Authorization", "Bearer dev-pessoa-" + idPessoa + "-email");
    }

    @Test
    void euDizOMetodoDeLoginEOsRecursos() throws Exception {
        mvc.perform(comToken(get("/v1/eu"), 4)).andExpect(status().isOk())
                .andExpect(jsonPath("$.metodoLogin").value("GOV_BR"))
                .andExpect(jsonPath("$.recursos.carteiraPdf").value(true))
                .andExpect(jsonPath("$.recursos.ouvidoria").doesNotExist());
        mvc.perform(comTokenEmail(get("/v1/eu"), 4)).andExpect(status().isOk())
                .andExpect(jsonPath("$.pessoa.id").value(4))
                .andExpect(jsonPath("$.metodoLogin").value("EMAIL"))
                .andExpect(jsonPath("$.recursos.carteiraPdf").value(false))
                .andExpect(jsonPath("$.recursos.ouvidoria").doesNotExist());
    }

    @Test
    void carteiraPdfSoComLoginGovBr() throws Exception {
        for (String caminho : new String[] {"/v1/pessoas/4/carteira.pdf", "/v1/pessoas/5/carteira.pdf"}) {
            mvc.perform(comTokenEmail(get(caminho), 4)).andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                    .andExpect(jsonPath("$.type").value("/problemas/login-gov-br-necessario"))
                    .andExpect(jsonPath("$.title").value("Login gov.br necessário"));
            mvc.perform(get(caminho)).andExpect(status().isUnauthorized());
        }
        // O teste de login vem antes do acesso: com e-mail, até pessoa sem vínculo dá o mesmo 403
        mvc.perform(comTokenEmail(get("/v1/pessoas/48/carteira.pdf"), 4)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.type").value("/problemas/login-gov-br-necessario"));
    }

    @Test
    void soAVacinaAtrasadaTemDataPrevista() throws Exception {
        var pessoa = comToken(get("/v1/pessoas/5/situacao-vacinal"), 4);
        mvc.perform(pessoa).andExpect(status().isOk())
                // Rotavírus D1 do Heitor: recomendada aos 2 meses
                .andExpect(jsonPath("$.vacinas[?(@.vacina.id == 5)].dataPrevistaAtraso")
                        .value(org.hamcrest.Matchers.contains("2026-07-07")))
                .andExpect(jsonPath("$.vacinas[?(@.statusAba != 'ATRASADA')].dataPrevistaAtraso")
                        .value(org.hamcrest.Matchers.everyItem(org.hamcrest.Matchers.nullValue())));
    }

    @Test
    void ouvidoriaParaTodos() throws Exception {
        mvc.perform(comTokenEmail(get("/v1/ouvidoria"), 4)).andExpect(status().isOk());
        mvc.perform(get("/v1/ouvidoria")).andExpect(status().isOk());
        mvc.perform(comToken(get("/v1/ouvidoria"), 4)).andExpect(status().isOk())
                .andExpect(jsonPath("$.canais[0].telefone").value("0800 281 1520"))
                .andExpect(jsonPath("$.canais[1].whatsapp").value("(81) 9117-1407"))
                .andExpect(jsonPath("$.canais[2].telefone").value("136"));
    }

    @Test
    void carteiraPdfDoResponsavelEDoDependente() throws Exception {
        for (int id : new int[] {4, 5}) {
            byte[] pdf = mvc.perform(comToken(get("/v1/pessoas/" + id + "/carteira.pdf"), 4))
                    .andExpect(status().isOk())
                    .andExpect(content().contentType("application/pdf"))
                    .andExpect(header().string("Content-Disposition",
                            "attachment; filename=\"carteira-vacinacao-" + id + ".pdf\""))
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andReturn().getResponse().getContentAsByteArray();
            String texto = textoDoPdf(pdf);
            Pessoa p = pessoas.findById(id).orElseThrow();
            assertThat(texto).contains("Carteira de vacinação", p.getNome(), "Meu SUS Digital", "sintéticos");
            if (p.getCpf() != null) {
                assertThat(texto).doesNotContain(p.getCpf());
            }
            if (p.getCns() != null) {
                assertThat(texto).doesNotContain(p.getCns());
            }
            assertThat(texto).doesNotContainPattern("\\b(CPF|CNS|CID)\\b");
        }
        // Sem vínculo com a pessoa: o mesmo 403 de sempre
        mvc.perform(comToken(get("/v1/pessoas/48/carteira.pdf"), 4)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.title").value("Sem acesso"));
        mvc.perform(comToken(get("/v1/pessoas/4/carteira.pdf"), 5)).andExpect(status().isForbidden());
    }

    @Test
    void carteiraPdfTrazAsDosesRegistradas() throws Exception {
        String texto = textoDoPdf(mvc.perform(comToken(get("/v1/pessoas/5/carteira.pdf"), 4))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray());
        String registros = mvc.perform(comToken(get("/v1/pessoas/5/registros"), 4))
                .andReturn().getResponse().getContentAsString();
        com.fasterxml.jackson.databind.JsonNode lista = new com.fasterxml.jackson.databind.ObjectMapper()
                .readTree(registros).path("registros");
        assertThat(lista.size()).isPositive();
        for (com.fasterxml.jackson.databind.JsonNode r : lista) {
            java.time.LocalDate data = java.time.LocalDate.parse(r.path("dataAplicacao").asText());
            assertThat(texto).contains(data.format(java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy")));
            if (!r.path("lote").isNull()) {
                assertThat(texto).contains(r.path("lote").asText());
            }
        }
    }

    static String textoDoPdf(byte[] pdf) throws java.io.IOException {
        assertThat(new String(pdf, 0, 5, java.nio.charset.StandardCharsets.US_ASCII)).isEqualTo("%PDF-");
        try (org.apache.pdfbox.pdmodel.PDDocument doc = org.apache.pdfbox.Loader.loadPDF(pdf)) {
            return new org.apache.pdfbox.text.PDFTextStripper().getText(doc);
        }
    }

    @Test
    void modoVisitanteAbreSoDadoPublico() throws Exception {
        // Sem token: unidades, vacinas, campanhas e a lista da demonstração
        for (String caminho : new String[] {"/v1/unidades", "/v1/unidades?vacina=4&lat=-8.12&lng=-34.93",
                "/v1/unidades/9", "/v1/vacinas", "/v1/campanhas", "/v1/campanhas?vigentes=true", "/v1/demo/pessoas",
                "/v1/ouvidoria"}) {
            mvc.perform(get(caminho)).andExpect(status().isOk());
        }
        // Dado de pessoa continua exigindo login
        for (String caminho : new String[] {"/v1/campanhas?idPessoa=5", "/v1/eu", "/v1/eu/lembretes",
                "/v1/pessoas/5/situacao-vacinal", "/v1/pessoas/5/registros", "/v1/pessoas/5/carteira.pdf"}) {
            mvc.perform(get(caminho)).andExpect(status().isUnauthorized())
                    .andExpect(content().contentTypeCompatibleWith("application/problem+json"));
        }
        // Com token inválido, mesmo rota pública dá 401; com token válido, idPessoa funciona
        mvc.perform(get("/v1/unidades").header("Authorization", "Bearer token-qualquer"))
                .andExpect(status().isUnauthorized());
        mvc.perform(comToken(get("/v1/campanhas?idPessoa=5"), 4)).andExpect(status().isOk());
        // Visitante não escreve nada
        assertThat(mvc.perform(post("/v1/unidades")).andReturn().getResponse().getStatus()).isIn(401, 404, 405);
    }

    @Test
    void entrarComoListaPessoasSemCpfNemCns() throws Exception {
        String corpo = mvc.perform(get("/v1/demo/pessoas")).andExpect(status().isOk())
                .andExpect(jsonPath("$.pessoas.length()").value(8))
                .andExpect(jsonPath("$.pessoas[0].id").value(4))
                .andExpect(jsonPath("$.pessoas[0].tokenGovBr").value("dev-pessoa-4"))
                .andExpect(jsonPath("$.pessoas[0].tokenEmail").value("dev-pessoa-4-email"))
                .andExpect(jsonPath("$.pessoas[0].dependentes[0].id").value(5))
                .andExpect(jsonPath("$.pessoas[*].cpf").isEmpty())
                .andExpect(jsonPath("$.pessoas[*].cns").isEmpty())
                .andReturn().getResponse().getContentAsString();
        for (int id : new int[] {1, 4, 5, 26, 46, 48, 94, 95, 110, 111, 115, 116, 402}) {
            Pessoa p = pessoas.findById(id).orElseThrow();
            if (p.getCpf() != null) {
                assertThat(corpo).doesNotContain(p.getCpf());
            }
            if (p.getCns() != null) {
                assertThat(corpo).doesNotContain(p.getCns());
            }
        }
        // O token da lista funciona
        mvc.perform(get("/v1/eu").header("Authorization", "Bearer dev-pessoa-46")).andExpect(status().isOk())
                .andExpect(jsonPath("$.dependentes[*].pessoa.id").value(org.hamcrest.Matchers.hasItem(48)));
    }

    @Test
    void latitudeSemLongitudeDa400() throws Exception {
        mvc.perform(comToken(get("/v1/unidades?lat=-8.12"), 4)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Envie latitude e longitude juntas."));
    }

    @Test
    void naoExisteEndpointDeEscrita() throws Exception {
        int statusPost = mvc.perform(comToken(post("/v1/pessoas/5/registros"), 4)).andReturn().getResponse().getStatus();
        assertThat(statusPost).isIn(404, 405);
    }

    @Test
    void logsNaoTemCpfCnsNemNome(CapturedOutput saida) throws Exception {
        mvc.perform(comToken(get("/v1/pessoas/5/situacao-vacinal"), 4)).andExpect(status().isOk());
        mvc.perform(comToken(get("/v1/pessoas/5/registros"), 4)).andExpect(status().isOk());
        mvc.perform(comToken(get("/v1/pessoas/48/situacao-vacinal"), 4)).andExpect(status().isForbidden());
        mvc.perform(comToken(get("/v1/eu/lembretes"), 4)).andExpect(status().isOk());
        mvc.perform(comToken(get("/v1/pessoas/48/lembretes"), 46)).andExpect(status().isOk());
        for (int id : new int[] {4, 5, 48}) {
            Pessoa p = pessoas.findById(id).orElseThrow();
            assertThat(saida.getAll()).doesNotContain(p.getNome());
            if (p.getCpf() != null) {
                assertThat(saida.getAll()).doesNotContain(p.getCpf());
            }
            if (p.getCns() != null) {
                assertThat(saida.getAll()).doesNotContain(p.getCns());
            }
        }
    }
}

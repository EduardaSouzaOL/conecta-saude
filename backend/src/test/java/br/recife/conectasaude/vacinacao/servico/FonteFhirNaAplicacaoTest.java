package br.recife.conectasaude.vacinacao.servico;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.recife.conectasaude.vacinacao.BancoDeTeste;
import br.recife.conectasaude.vacinacao.TextoPdf;
import br.recife.conectasaude.vacinacao.api.Respostas;
import br.recife.conectasaude.vacinacao.fonte.FonteBancoSintetico;
import br.recife.conectasaude.vacinacao.fonte.FonteFhirLocal;
import br.recife.conectasaude.vacinacao.fonte.FonteRegistrosVacinacao;
import org.assertj.core.groups.Tuple;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/**
 * A mesma caderneta, pelos mesmos endpoints, com a fonte de registros escolhida só pela configuração
 * ({@code minha-vacinacao.fonte}). Cada subclasse sobe a aplicação com uma fonte e herda o teste
 * compartilhado: se ele passa nas duas, histórico e PDF não dependem da origem do dado.
 *
 * <p>Caso usado: pessoa sintética 26, registro {@code SIM-RIA-000324} (vacina 67, dose 9), que é a dose
 * 32 do calendário, aplicada em 09/10/2021, lote SIMRZ4010. Está no espelho do banco e no exemplo FHIR.
 */
@AutoConfigureMockMvc
abstract class CadernetaComFonteConfigurada extends BancoDeTeste {

    static final int PESSOA = 26;
    static final String REGISTRO = "SIM-RIA-000324";

    @Autowired MockMvc mvc;
    @Autowired FonteRegistrosVacinacao fonte;

    @Test
    void mesmaCadernetaExibeDoseSinteticaPelosMesmosEndpoints() throws Exception {
        String token = "Bearer dev-pessoa-" + PESSOA;
        String doRegistro = "$.registros[?(@.id == '" + REGISTRO + "')]";

        mvc.perform(get("/v1/pessoas/{id}/registros", PESSOA).header("Authorization", token))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath(doRegistro + ".idDose").value(32))
                .andExpect(jsonPath(doRegistro + ".dataAplicacao").value("2021-10-09"))
                .andExpect(jsonPath(doRegistro + ".lote").value("SIMRZ4010"));

        byte[] pdf = mvc.perform(get("/v1/pessoas/{id}/carteira.pdf", PESSOA).header("Authorization", token))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andReturn().getResponse().getContentAsByteArray();
        // O identificador do registro não vai para o PDF; a data e o lote vão.
        assertThat(TextoPdf.de(pdf)).contains("09/10/2021", "SIMRZ4010");
    }
}

/** Fonte padrão: o espelho {@code registro_vacinacao} da base sintética. */
@TestPropertySource(properties = "minha-vacinacao.fonte=banco")
class FonteBancoNaAplicacaoTest extends CadernetaComFonteConfigurada {

    @Test
    void usaEspelhoDoBanco() {
        assertThat(fonte).isInstanceOf(FonteBancoSintetico.class);
    }
}

/** A aplicação inteira com {@code minha-vacinacao.fonte=fhir}, lendo os exemplos do repositório. */
@TestPropertySource(properties = {
        "minha-vacinacao.fonte=fhir",
        "minha-vacinacao.fhir.pasta=../docs/banco-de-dados/sintetico/exemplos-fhir"
})
class FonteFhirNaAplicacaoTest extends CadernetaComFonteConfigurada {

    @Autowired SituacaoVacinalService situacao;

    @Test
    void registroDoArquivoChegaNaRespostaComADoseResolvida() {
        assertThat(fonte).isInstanceOf(FonteFhirLocal.class);

        // Na fonte FHIR, a pessoa 26 só tem o registro do exemplo, ligado à dose 32 do calendário.
        assertThat(situacao.registros(PESSOA).registros())
                .extracting(Respostas.RegistroVacinacao::id, Respostas.RegistroVacinacao::idDose)
                .containsExactly(Tuple.tuple(REGISTRO, 32));
    }
}

package br.recife.conectasaude.vacinacao.servico;

import static org.assertj.core.api.Assertions.assertThat;

import br.recife.conectasaude.vacinacao.BancoDeTeste;
import br.recife.conectasaude.vacinacao.api.Respostas;
import br.recife.conectasaude.vacinacao.fonte.FonteFhirLocal;
import br.recife.conectasaude.vacinacao.fonte.FonteRegistrosVacinacao;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.TestPropertySource;

/** A aplicação inteira com {@code minha-vacinacao.fonte=fhir}, lendo os exemplos do repositório. */
@TestPropertySource(properties = {
        "minha-vacinacao.fonte=fhir",
        "minha-vacinacao.fhir.pasta=../docs/banco-de-dados/sintetico/exemplos-fhir"
})
class FonteFhirNaAplicacaoTest extends BancoDeTeste {

    @Autowired FonteRegistrosVacinacao fonte;
    @Autowired SituacaoVacinalService situacao;

    @Test
    void registroDoArquivoChegaNaRespostaComADoseResolvida() {
        assertThat(fonte).isInstanceOf(FonteFhirLocal.class);

        // Pessoa 26 da base: o exemplo SIM-RIA-000324 (vacina 67, dose 9) é a dose 32 no espelho.
        assertThat(situacao.registros(26).registros())
                .extracting(Respostas.RegistroVacinacao::id, Respostas.RegistroVacinacao::idDose)
                .containsExactly(org.assertj.core.groups.Tuple.tuple("SIM-RIA-000324", 32));
    }
}

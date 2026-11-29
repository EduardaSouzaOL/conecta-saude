package br.recife.conectasaude.vacinacao.fonte;

import static org.assertj.core.api.Assertions.assertThat;

import br.recife.conectasaude.vacinacao.BancoDeTeste;
import br.recife.conectasaude.vacinacao.dados.Pessoa;
import br.recife.conectasaude.vacinacao.dados.PessoaRepository;
import java.time.LocalDate;
import java.util.List;
import org.hl7.fhir.r4.model.Immunization;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;

class FonteBancoSinteticoTest extends BancoDeTeste {

    @Autowired FonteRegistrosVacinacao fonte;
    @Autowired PessoaRepository pessoas;
    @Autowired ConversorImmunization conversor;

    @Test
    void usaOBancoSinteticoComoFonte() {
        assertThat(fonte).isInstanceOf(FonteBancoSintetico.class);
    }

    @Test
    void buscaPorCnsOuCpf() {
        Pessoa heitor = pessoas.findById(5).orElseThrow();
        List<RegistroVacinacao> porCns = fonte.buscarPorPessoa(new IdentificacaoPessoa(null, heitor.getCns()));
        assertThat(porCns).hasSize(8);
        assertThat(fonte.buscarPorPessoa(new IdentificacaoPessoa(heitor.getCpf(), null))).isEqualTo(porCns);

        RegistroVacinacao maisRecente = porCns.get(0);
        assertThat(maisRecente.identificadorExterno()).isEqualTo("SIM-RIA-000041");
        assertThat(maisRecente.idDoseEsquema()).isEqualTo(15);
        assertThat(maisRecente.codigoImunobiologico()).isEqualTo("45");
        assertThat(maisRecente.codigoDose()).isEqualTo("2");
        assertThat(maisRecente.codigoFabricante()).isEqualTo("27880");
        assertThat(maisRecente.dataAplicacao()).isEqualTo(LocalDate.of(2026, 11, 8));
        assertThat(maisRecente.isTranscricao()).isFalse();
    }

    @Test
    void pessoaDesconhecidaOuIdentificadorInvalido() {
        assertThat(fonte.buscarPorPessoa(new IdentificacaoPessoa("00000000000", null))).isEmpty();
        assertThat(fonte.buscarPorPessoa(new IdentificacaoPessoa("123", "123"))).isEmpty();
        assertThat(fonte.buscarPorPessoa(new IdentificacaoPessoa(null, null))).isEmpty();
    }

    static List<ExemplosFhir.Exemplo> exemplos() {
        return ExemplosFhir.todos();
    }

    /** O Immunization de exemplo e o registro do banco são o mesmo registro, campo a campo. */
    @ParameterizedTest
    @MethodSource("exemplos")
    void exemploFhirBateComRegistroDoBanco(ExemplosFhir.Exemplo exemplo) {
        Immunization imm = conversor.lerJson(exemplo.json());
        RegistroVacinacao doFhir = conversor.converter(imm, exemplo.identificadorExterno());
        String paciente = conversor.identificadorPaciente(imm).orElseThrow();

        // Os exemplos identificam o paciente pelo CPF ou pelo CNS.
        RegistroVacinacao doBanco = fonte.buscarPorPessoa(new IdentificacaoPessoa(paciente, paciente)).stream()
                .filter(r -> r.identificadorExterno().equals(exemplo.identificadorExterno()))
                .findFirst().orElseThrow();

        // Campos que os exemplos não trazem: idDoseEsquema (de-para), validade do lote, CNES e data
        // de registro na fonte.
        assertThat(doFhir)
                .usingRecursiveComparison()
                .ignoringFields("idDoseEsquema", "dataValidadeLote",
                        "cnesEstabelecimento", "dataRegistroNaFonte")
                .isEqualTo(doBanco);
    }
}

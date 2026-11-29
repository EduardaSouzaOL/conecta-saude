package br.recife.conectasaude.vacinacao.fonte;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.TimeZone;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** A fonte FHIR local, com os 3 exemplos do repositório e variações deles. Não precisa de banco. */
class FonteFhirLocalTest {

    private static final ConversorImmunization conversor = new ConversorImmunization();
    private static final ValidadorImmunization validador = new ValidadorImmunization();

    private static FonteFhirLocal fonte(Path pasta) {
        return new FonteFhirLocal(conversor, validador, pasta);
    }

    private static ExemplosFhir.Exemplo exemplo() {
        return ExemplosFhir.todos().get(2);
    }

    private static IdentificacaoPessoa paciente(ExemplosFhir.Exemplo exemplo) {
        String numero = conversor.identificadorPaciente(conversor.lerJson(exemplo.json())).orElseThrow();
        return new IdentificacaoPessoa(numero, numero);
    }

    private static void gravar(Path pasta, String nome, String json) throws IOException {
        Files.writeString(pasta.resolve(nome + ".json"), json, StandardCharsets.UTF_8);
    }

    private static String trocar(String json, String de, String para) {
        assertThat(json).contains(de);
        return json.replace(de, para);
    }

    @Test
    void leOsExemplosEUsaONomeDoArquivoSemIdentificador() {
        FonteFhirLocal fonte = fonte(ExemplosFhir.PASTA);
        for (ExemplosFhir.Exemplo exemplo : ExemplosFhir.todos()) {
            assertThat(fonte.buscarPorPessoa(paciente(exemplo)))
                    .extracting(RegistroVacinacao::identificadorExterno)
                    .contains(exemplo.identificadorExterno());
        }
    }

    @Test
    void achaPeloCnsMesmoQuandoAPessoaTambemTemCpf() {
        String cns = conversor.identificadorPaciente(conversor.lerJson(exemplo().json())).orElseThrow();
        assertThat(cns).hasSize(15);
        assertThat(fonte(ExemplosFhir.PASTA).buscarPorPessoa(new IdentificacaoPessoa("00000000000", cns))).isNotEmpty();
    }

    @Test
    void ordenaDoMaisRecenteParaOMaisAntigo(@TempDir Path pasta) throws IOException {
        String json = exemplo().json();
        gravar(pasta, "antigo", trocar(json, "\"2021-10-09\"", "\"2020-01-05\""));
        gravar(pasta, "recente", json);
        assertThat(fonte(pasta).buscarPorPessoa(paciente(exemplo())))
                .extracting(RegistroVacinacao::dataAplicacao)
                .containsExactly(LocalDate.of(2021, 10, 9), LocalDate.of(2020, 1, 5));
    }

    @Test
    void identificadorDoPacienteFormatadoAindaEEncontrado(@TempDir Path pasta) throws IOException {
        String numero = paciente(exemplo()).cns();
        String formatado = numero.substring(0, 3) + " " + numero.substring(3);
        gravar(pasta, "formatado", trocar(exemplo().json(), numero, formatado));
        assertThat(fonte(pasta).buscarPorPessoa(paciente(exemplo()))).hasSize(1);
    }

    @Test
    void identificadorDoPacienteComTamanhoErradoImpedeASubida(@TempDir Path pasta) throws IOException {
        gravar(pasta, "curto", trocar(exemplo().json(), paciente(exemplo()).cns(), "123"));
        assertThatThrownBy(() -> fonte(pasta))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("curto.json");
    }

    @Test
    void validadeDoLoteNaoMudaDeDiaComOFusoDoServidor(@TempDir Path pasta) throws IOException {
        gravar(pasta, "validade", trocar(exemplo().json(), "\"lotNumber\"",
                "\"expirationDate\": \"2027-03-31\", \"lotNumber\""));
        TimeZone original = TimeZone.getDefault();
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        try {
            assertThat(fonte(pasta).buscarPorPessoa(paciente(exemplo())))
                    .extracting(RegistroVacinacao::dataValidadeLote)
                    .containsExactly(LocalDate.of(2027, 3, 31));
        } finally {
            TimeZone.setDefault(original);
        }
    }

    @Test
    void registroAnuladoOuNaoFeitoNaoEDose(@TempDir Path pasta) throws IOException {
        gravar(pasta, "anulado", trocar(exemplo().json(), "\"completed\"", "\"entered-in-error\""));
        gravar(pasta, "nao-feito", trocar(exemplo().json(), "\"completed\"", "\"not-done\""));
        assertThat(fonte(pasta).buscarPorPessoa(paciente(exemplo()))).isEqualTo(List.of());
    }

    @Test
    void registroIncompletoImpedeASubidaSemCitarOPaciente(@TempDir Path pasta) throws IOException {
        gravar(pasta, "sem-estrategia", trocar(exemplo().json(), "BREstrategiaVacinacao-1.0", "outra-extensao"));
        String numero = paciente(exemplo()).cns();
        assertThatThrownBy(() -> fonte(pasta))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("sem-estrategia.json")
                .hasMessageContaining("estratégia")
                .message().doesNotContain(numero);
    }
}

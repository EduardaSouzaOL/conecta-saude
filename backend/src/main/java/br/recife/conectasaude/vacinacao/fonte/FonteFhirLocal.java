package br.recife.conectasaude.vacinacao.fonte;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Stream;
import org.hl7.fhir.r4.model.Immunization;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Registros lidos de uma pasta com um {@code Immunization} da RNDS por arquivo {@code .json}, para
 * exercitar o formato real sem acesso à RNDS. A pasta é lida uma vez, na subida: arquivo inválido
 * ou incompleto impede a aplicação de subir (um registro ignorado viraria dose "faltando").
 *
 * <p>Só entram registros {@code completed}: {@code not-done} e {@code entered-in-error} não são dose
 * tomada. As mensagens de erro citam o arquivo, nunca o paciente (RNF04).
 */
@Component
@ConditionalOnProperty(name = "minha-vacinacao.fonte", havingValue = "fhir")
public class FonteFhirLocal implements FonteRegistrosVacinacao {

    private static final Comparator<RegistroVacinacao> MAIS_RECENTE_PRIMEIRO = Comparator
            .comparing(RegistroVacinacao::dataAplicacao)
            .thenComparing(RegistroVacinacao::identificadorExterno)
            .reversed();

    /** CPF ou CNS -> registros. */
    private final Map<String, List<RegistroVacinacao>> porPaciente = new HashMap<>();

    public FonteFhirLocal(ConversorImmunization conversor, ValidadorImmunization validador,
            @Value("${minha-vacinacao.fhir.pasta}") Path pasta) {
        Set<String> identificadores = new HashSet<>();
        for (Path arquivo : arquivosJson(pasta)) {
            Immunization imm = conversor.lerJson(ler(arquivo));
            List<String> erros = validador.erros(imm);
            if (!erros.isEmpty()) {
                throw invalido(arquivo, "não é um Immunization válido: " + erros.size() + " erro(s)");
            }
            if (imm.getStatus() != Immunization.ImmunizationStatus.COMPLETED) {
                continue;
            }
            String paciente = chavePaciente(conversor.identificadorPaciente(imm)
                    .orElseThrow(() -> invalido(arquivo, "sem patient.identifier")))
                    .orElseThrow(() -> invalido(arquivo, "patient.identifier não é CPF nem CNS"));
            RegistroVacinacao registro = conversor.converter(imm, identificador(imm, arquivo));
            exigir(arquivo, registro.codigoImunobiologico(), "vaccineCode");
            exigir(arquivo, registro.codigoDose(), "protocolApplied.doseNumber");
            exigir(arquivo, registro.codigoEstrategia(), "estratégia");
            exigir(arquivo, registro.dataAplicacao(), "occurrenceDateTime");
            if (!identificadores.add(registro.identificadorExterno())) {
                throw invalido(arquivo, "identificador repetido: " + registro.identificadorExterno());
            }
            porPaciente.computeIfAbsent(paciente, k -> new ArrayList<>()).add(registro);
        }
    }

    @Override
    public List<RegistroVacinacao> buscarPorPessoa(IdentificacaoPessoa pessoa) {
        return Stream.of(pessoa.cpf(), pessoa.cns())
                .filter(porPaciente::containsKey)
                .flatMap(numero -> porPaciente.get(numero).stream())
                .sorted(MAIS_RECENTE_PRIMEIRO)
                .toList();
    }

    /** O número como {@link IdentificacaoPessoa} o escreve, para a busca achar; vazio se não é CPF nem CNS. */
    private static Optional<String> chavePaciente(String numero) {
        IdentificacaoPessoa pessoa = new IdentificacaoPessoa(numero, numero);
        return Optional.ofNullable(pessoa.cpf()).or(() -> Optional.ofNullable(pessoa.cns()));
    }

    /** {@code identifier} do recurso; sem ele, o id; sem os dois, o nome do arquivo. */
    private static String identificador(Immunization imm, Path arquivo) {
        if (imm.hasIdentifier() && imm.getIdentifierFirstRep().hasValue()) {
            return imm.getIdentifierFirstRep().getValue();
        }
        if (imm.getIdElement().hasIdPart()) {
            return imm.getIdElement().getIdPart();
        }
        return arquivo.getFileName().toString().replaceFirst("\\.json$", "");
    }

    private static List<Path> arquivosJson(Path pasta) {
        try (Stream<Path> arquivos = Files.list(pasta)) {
            return arquivos.filter(p -> p.toString().endsWith(".json")).sorted().toList();
        } catch (IOException e) {
            throw new UncheckedIOException("Não foi possível ler a pasta FHIR " + pasta, e);
        }
    }

    private static String ler(Path arquivo) {
        try {
            return Files.readString(arquivo, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException("Não foi possível ler " + arquivo.getFileName(), e);
        }
    }

    private static void exigir(Path arquivo, Object valor, String campo) {
        if (valor == null) {
            throw invalido(arquivo, "sem " + campo);
        }
    }

    private static IllegalStateException invalido(Path arquivo, String motivo) {
        return new IllegalStateException("Arquivo FHIR " + arquivo.getFileName() + ": " + motivo);
    }
}

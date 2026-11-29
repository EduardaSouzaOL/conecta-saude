package br.recife.conectasaude.vacinacao.regra;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Period;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

/**
 * Regra de situação vacinal (RN01), em Java puro, sem Spring e sem banco. Recebe o calendário e as
 * equivalências como DADOS (RNF07) e os registros da pessoa. Segue as fontes oficiais (D19); a regra
 * completa, com as fontes, está em docs/16-regra-situacao-vacinal.md.
 *
 * <p>Fontes: <b>[PNI-REG]</b> "Regras de entrada de dados 4" (PNI, 04/09/2026): faixa etária,
 * intervalo mínimo e sequência das doses. <b>[CNV-2026]</b> Calendário Nacional 2026: idade
 * recomendada. <b>[MNP]</b> Manual de Normas e Procedimentos para Vacinação (MS, 2014): esquema
 * interrompido não é reiniciado. Nenhuma idade ou intervalo fica no código: tudo vem de
 * {@link DoseCalendario} (tabela {@code dose_esquema}).
 *
 * <p>Para cada dose, vale o primeiro passo que se encaixa:
 * <ol>
 *   <li>há registro que cumpre a dose: {@code EM_DIA};
 *   <li>a pessoa passou da idade máxima da dose: sai da lista, vai para "fora da idade" [PNI-REG];
 *   <li>a dose anterior do esquema não tem registro: {@code AINDA_NAO_DISPONIVEL}, com a orientação
 *       {@code DOSE_ANTERIOR_SEM_REGISTRO} quando a anterior já passou da idade recomendada dela
 *       [PNI-REG: sequência, "sem D1 não há D2"];
 *   <li>a pessoa ainda não tem a idade mínima: {@code AINDA_NAO_DISPONIVEL} com a data [PNI-REG];
 *   <li>não passou o intervalo mínimo desde a dose anterior: {@code AINDA_NAO_DISPONIVEL} com a data;
 *       se já passou da idade recomendada, também {@code ATUALIZAR_CADERNETA} [PNI-REG];
 *   <li>passou da idade recomendada: {@code ATRASADA} [CNV-2026] (no dia seguinte à data recomendada, D17);
 *   <li>senão: {@code PODE_TOMAR}.
 * </ol>
 * Data disponível = a mais tarde entre nascimento + idade mínima e dose anterior + intervalo mínimo.
 * Idades e intervalos são períodos de calendário ("1M15D", "6 meses", "4 anos"), como nas fontes.
 * Dose anterior: a oficial de outra vacina, quando a planilha manda (ex.: Penta D3 antes da DTP R1),
 * ou a de número anterior no mesmo esquema.
 * Esquema interrompido continua de onde parou ("não se reinicia o esquema vacinal", [MNP-2024], p. 119):
 * o intervalo conta da dose anterior registrada.
 *
 * <p>Doses sem idade recomendada no calendário (influenza anual, hepatite B a partir dos 7 anos)
 * ficam fora do cálculo até a regra ser definida (pergunta 10 do changelog do contrato).
 */
public final class CalculadoraSituacaoVacinal {

    private final List<DoseCalendario> calendario;
    private final Equivalencias equivalencias;

    public CalculadoraSituacaoVacinal(List<DoseCalendario> calendario, Equivalencias equivalencias) {
        this.calendario = calendario.stream()
                .sorted(Comparator.comparingInt(DoseCalendario::idEsquema).thenComparingInt(DoseCalendario::numeroDose))
                .toList();
        this.equivalencias = Objects.requireNonNull(equivalencias);
    }

    private static final int TOLERANCIA_INTERVALO_PORCENTO = 10;

    public ResultadoSituacao calcular(LocalDate nascimento, LocalDate hoje, List<RegistroParaRegra> registros) {
        Map<String, Integer> doseDoRegistro = dePara(nascimento, registros);
        Map<Integer, RegistroParaRegra> cumpridas = associarRegistros(registros, doseDoRegistro);

        List<DoseCalculada> doses = new ArrayList<>();
        List<DoseCalendario> foraDaIdade = new ArrayList<>();
        for (DoseCalendario dose : calendario) {
            RegistroParaRegra registro = cumpridas.get(dose.idDose());
            if (dose.idadeRecomendada() == null) {
                if (!dose.calcularSemIdadeRecomendada()) {
                    continue;
                }
                if (registro == null) {
                    if (dose.idadeMinimaEsquema() != null && hoje.isBefore(nascimento.plus(dose.idadeMinimaEsquema()))) {
                        continue;
                    }
                    if (dose.idsDoseDispensadora().stream().anyMatch(cumpridas::containsKey)) {
                        continue;
                    }
                }
            }
            // Passo 2 [PNI-REG]: sem registro e já no limite da idade máxima oficial da dose
            // ("< 5A": fora a partir do 5º aniversário), contado no calendário.
            if (registro == null && dose.idadeLimite() != null
                    && !hoje.isBefore(nascimento.plus(dose.idadeLimite()))) {
                foraDaIdade.add(dose);
                continue;
            }
            doses.add(calcularDose(dose, nascimento, hoje, registro, cumpridas));
        }

        Comparator<DoseCalculada> porDataEId = Comparator
                .comparing(DoseCalculada::dataRecomendada, Comparator.nullsLast(Comparator.naturalOrder()))
                .thenComparingInt(d -> d.dose().idDose());
        doses.sort(porDataEId);
        foraDaIdade.sort(Comparator.comparingInt(DoseCalendario::idDose));

        // Próxima dose: a que fica disponível primeiro. Dose sem data (falta a anterior) não entra.
        DoseCalculada proxima = doses.stream()
                .filter(d -> d.situacao() == Situacao.AINDA_NAO_DISPONIVEL && d.dataDisponivel() != null)
                .min(Comparator.comparing(DoseCalculada::dataDisponivel).thenComparing(porDataEId))
                .orElse(null);

        LocalDateTime ultimaAtualizacao = registros.stream()
                .map(RegistroParaRegra::dataRegistroNaFonte)
                .filter(Objects::nonNull)
                .max(Comparator.naturalOrder())
                .orElse(null);

        List<Aviso> avisos = new ArrayList<>(List.of(
                Aviso.REGRA_EM_ALINHAMENTO, Aviso.PREVISAO_DE_ROTINA, Aviso.CARTAO_DESATUALIZADO, Aviso.ATRASO_REGISTRO));
        if (!foraDaIdade.isEmpty()) {
            avisos.add(Aviso.DOSE_FORA_DA_IDADE);
        }

        return new ResultadoSituacao(hoje, List.copyOf(doses), List.copyOf(foraDaIdade), resumir(doses), proxima,
                ultimaAtualizacao, List.copyOf(avisos), Map.copyOf(doseDoRegistro));
    }

    private DoseCalculada calcularDose(DoseCalendario dose, LocalDate nascimento, LocalDate hoje,
            RegistroParaRegra registro, Map<Integer, RegistroParaRegra> cumpridas) {
        LocalDate recomendada = dose.idadeRecomendada() == null ? null : nascimento.plus(dose.idadeRecomendada());
        // [PNI-REG] dose anterior oficial: a primeira candidata que tem registro.
        List<DoseCalendario> anteriores = anteriores(dose);
        RegistroParaRegra registroAnterior = anteriores.stream()
                .map(a -> cumpridas.get(a.idDose()))
                .filter(Objects::nonNull)
                .findFirst()
                .orElse(null);
        // [IN-2026] Algumas doses não exigem a anterior oficial (ex.: men ACWY aos 12 meses,
        // "independente do histórico"): sem registro dela, a dose segue só pela idade.
        boolean faltaAnterior = !anteriores.isEmpty() && registroAnterior == null && !dose.anteriorOpcional();

        // [PNI-REG] disponível = a mais tarde entre a idade mínima e o intervalo mínimo após a anterior,
        // com meses e anos de calendário.
        LocalDate pelaIdade = nascimento.plus(Optional.ofNullable(dose.idadeMinima()).orElse(Period.ZERO));
        LocalDate disponivel = null;
        if (!faltaAnterior) {
            disponivel = pelaIdade;
            if (registroAnterior != null) {
                LocalDate peloIntervalo = registroAnterior.dataAplicacao()
                        .plus(Optional.ofNullable(dose.intervaloMinimo()).orElse(Period.ZERO));
                if (peloIntervalo.isAfter(disponivel)) {
                    disponivel = peloIntervalo;
                }
            }
        }

        // Passo 1: há registro que cumpre a dose.
        if (registro != null) {
            List<Aviso> orientacoes = aplicadaCedoDemais(dose, registro, pelaIdade, registroAnterior)
                    ? List.of(Aviso.DOSE_ANTES_DO_PRAZO) : List.of();
            return new DoseCalculada(dose, Situacao.EM_DIA, recomendada, disponivel, registro, orientacoes);
        }
        // Passo 3 [PNI-REG]: a dose seguinte só existe depois da anterior ("sem D1 não há D2").
        // A orientação só aparece quando a dose anterior já devia ter sido tomada (passou da idade
        // recomendada dela); antes disso a dose seguinte é só "ainda não disponível".
        if (faltaAnterior) {
            Period idadeRecAnterior = anteriores.get(0).idadeRecomendada();
            boolean anteriorVencida = idadeRecAnterior != null && hoje.isAfter(nascimento.plus(idadeRecAnterior));
            return new DoseCalculada(dose, Situacao.AINDA_NAO_DISPONIVEL, recomendada, null, null,
                    anteriorVencida ? List.of(Aviso.DOSE_ANTERIOR_SEM_REGISTRO) : List.of());
        }
        // Passo 4 [PNI-REG]: antes da idade mínima.
        if (hoje.isBefore(pelaIdade)) {
            return new DoseCalculada(dose, Situacao.AINDA_NAO_DISPONIVEL, recomendada, disponivel, null, List.of());
        }
        // Passo 5 [PNI-REG]: intervalo mínimo depois da dose anterior ainda não cumprido.
        if (hoje.isBefore(disponivel)) {
            List<Aviso> orientacoes = (recomendada != null && hoje.isAfter(recomendada))
                    ? List.of(Aviso.ATUALIZAR_CADERNETA) : List.of();
            return new DoseCalculada(dose, Situacao.AINDA_NAO_DISPONIVEL, recomendada, disponivel, null, orientacoes);
        }
        // Passos 6 e 7 [CNV-2026]: dose liberada; atrasada apenas quando há idade recomendada e já passou.
        // Doses sem idade recomendada (ex.: Hepatite B >= 7 anos, D24) ficam sempre PODE_TOMAR (nunca ATRASADA).
        Situacao situacao = (recomendada != null && hoje.isAfter(recomendada)) ? Situacao.ATRASADA : Situacao.PODE_TOMAR;
        return new DoseCalculada(dose, situacao, recomendada, disponivel, null, List.of());
    }

    /**
     * A dose continua contando como tomada; isto só decide se a unidade precisa conferir. A idade
     * mínima não tem tolerância; o intervalo mínimo depois da dose anterior aceita até
     * {@value #TOLERANCIA_INTERVALO_PORCENTO}% a menos (docs/16).
     */
    private static boolean aplicadaCedoDemais(DoseCalendario dose, RegistroParaRegra registro,
            LocalDate pelaIdade, RegistroParaRegra registroAnterior) {
        if (registro.dataAplicacao().isBefore(pelaIdade)) {
            return true;
        }
        if (registroAnterior == null || dose.intervaloMinimo() == null) {
            return false;
        }
        LocalDate anterior = registroAnterior.dataAplicacao();
        long exigido = ChronoUnit.DAYS.between(anterior, anterior.plus(dose.intervaloMinimo()));
        long cumprido = ChronoUnit.DAYS.between(anterior, registro.dataAplicacao());
        return cumprido * 100 < exigido * (100 - TOLERANCIA_INTERVALO_PORCENTO);
    }

    /**
     * Doses anteriores possíveis, por prioridade: as oficiais de outra vacina ({@code dose_anterior_oficial})
     * ou, sem elas, a dose de número anterior no mesmo esquema. Vazia = primeira dose.
     */
    private List<DoseCalendario> anteriores(DoseCalendario dose) {
        if (!dose.idsDoseAnteriorOficial().isEmpty()) {
            return dose.idsDoseAnteriorOficial().stream()
                    .flatMap(id -> calendario.stream().filter(d -> d.idDose() == id))
                    .toList();
        }
        return calendario.stream()
                .filter(d -> d.idEsquema() == dose.idEsquema() && d.numeroDose() == dose.numeroDose() - 1)
                .toList();
    }

    /**
     * De-para de cada registro: a dose que a fonte já informa ou, sem ela, a dose da mesma vacina com
     * o mesmo código RNDS (BRDose). Quando o código serve a mais de uma dose (ex.: reforços da men
     * ACWY), vale a de idade recomendada mais próxima da data da aplicação; a dose não é descartada
     * por ter sido aplicada antes da idade mínima. A estratégia não é considerada. Registros com equivalência configurada não entram aqui.
     */
    private Map<String, Integer> dePara(LocalDate nascimento, List<RegistroParaRegra> registros) {
        Map<String, Integer> doseDoRegistro = new HashMap<>();
        for (RegistroParaRegra r : registros) {
            if (r.idDoseEsquema() != null) {
                doseDoRegistro.put(r.idRegistro(), r.idDoseEsquema());
                continue;
            }
            if (r.idVacina() == null || r.codigoDose() == null
                    || !equivalencias.de(r.codigoImunobiologico()).isEmpty()) {
                continue;
            }
            calendario.stream()
                    .filter(d -> d.idVacina() == r.idVacina() && r.codigoDose().equals(d.codigoDoseRnds()))
                    .min(Comparator.comparingLong(d -> distanciaDaIdade(d, nascimento, r.dataAplicacao())))
                    .ifPresent(d -> doseDoRegistro.put(r.idRegistro(), d.idDose()));
        }
        return doseDoRegistro;
    }

    /** Dias entre a aplicação e a idade recomendada da dose (sem ela, a idade mínima). */
    private static long distanciaDaIdade(DoseCalendario d, LocalDate nascimento, LocalDate data) {
        Period idade = d.idadeRecomendada() != null ? d.idadeRecomendada()
                : Objects.requireNonNullElse(d.idadeMinima(), Period.ZERO);
        return Math.abs(ChronoUnit.DAYS.between(nascimento.plus(idade), data));
    }

    /**
     * Liga cada dose do calendário ao registro que a cumpre. Ordem: (1) {@link #dePara}; (2)
     * equivalências configuradas (ex.: tetra viral = SCR D2 + varicela D1); (3) registro sem
     * dose do calendário, mas com vacina do catálogo, cumpre a primeira dose ainda sem registro
     * dessa vacina (ex.: HPV em esquema especial cumpre a dose de rotina) [provisório].
     */
    private Map<Integer, RegistroParaRegra> associarRegistros(List<RegistroParaRegra> registros,
            Map<String, Integer> doseDoRegistro) {
        List<RegistroParaRegra> porData = registros.stream()
                .sorted(Comparator.comparing(RegistroParaRegra::dataAplicacao)
                        .thenComparing(RegistroParaRegra::idRegistro))
                .toList();
        Map<Integer, RegistroParaRegra> cumpridas = new HashMap<>();
        List<RegistroParaRegra> semDose = new ArrayList<>();
        for (RegistroParaRegra r : porData) {
            Integer idDose = doseDoRegistro.get(r.idRegistro());
            if (idDose != null) {
                cumpridas.putIfAbsent(idDose, r);
            } else {
                semDose.add(r);
            }
        }
        for (RegistroParaRegra r : semDose) {
            List<Equivalencias.DoseEquivalente> equivalentes = equivalencias.de(r.codigoImunobiologico());
            if (!equivalentes.isEmpty()) {
                for (Equivalencias.DoseEquivalente eq : equivalentes) {
                    calendario.stream()
                            .filter(d -> d.idVacina() == eq.idVacina() && d.numeroDose() == eq.numeroDose())
                            .filter(d -> !cumpridas.containsKey(d.idDose()))
                            .findFirst()
                            .ifPresent(d -> cumpridas.put(d.idDose(), r));
                }
            } else if (r.idVacina() != null) {
                calendario.stream()
                        .filter(d -> d.idVacina() == r.idVacina()
                                && (d.idadeRecomendada() != null || d.calcularSemIdadeRecomendada()))
                        .filter(d -> !cumpridas.containsKey(d.idDose()))
                        .findFirst()
                        .ifPresent(d -> cumpridas.put(d.idDose(), r));
            }
        }
        return cumpridas;
    }

    private static ResultadoSituacao.Resumo resumir(List<DoseCalculada> doses) {
        int atrasadas = 0, podeTomar = 0, emDia = 0, ainda = 0;
        for (DoseCalculada d : doses) {
            switch (d.situacao()) {
                case ATRASADA -> atrasadas++;
                case PODE_TOMAR -> podeTomar++;
                case EM_DIA -> emDia++;
                case AINDA_NAO_DISPONIVEL -> ainda++;
            }
        }
        return new ResultadoSituacao.Resumo(atrasadas, podeTomar, emDia, ainda);
    }
}

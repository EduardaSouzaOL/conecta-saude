package br.recife.conectasaude.vacinacao.regra;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * O que a regra precisa de um registro de vacinação.
 *
 * @param idRegistro identificador do registro na fonte
 * @param idDoseEsquema dose do calendário que a fonte já informa; {@code null} = resolver pelo código
 * @param codigoImunobiologico código RNDS (BRImunobiologico), usado nas equivalências
 * @param codigoDose código RNDS da dose (BRDose), usado no de-para; {@code null} se desconhecido
 * @param idVacina vacina do catálogo pelo de-para do imunobiológico; {@code null} se fora do catálogo
 * @param dataAplicacao data da aplicação
 * @param transcricao {@code true} se veio da transcrição do cartão físico
 * @param dataRegistroNaFonte quando ficou disponível na fonte
 * @param idUnidade id da unidade onde a dose foi aplicada; {@code null} se desconhecida
 * @param nomeUnidade nome da unidade onde a dose foi aplicada; {@code null} se desconhecida
 */
public record RegistroParaRegra(
        String idRegistro,
        Integer idDoseEsquema,
        String codigoImunobiologico,
        String codigoDose,
        Integer idVacina,
        LocalDate dataAplicacao,
        boolean transcricao,
        LocalDateTime dataRegistroNaFonte,
        Integer idUnidade,
        String nomeUnidade) {

    /** Registro sem código de dose nem unidade conhecida. */
    public RegistroParaRegra(String idRegistro, Integer idDoseEsquema, String codigoImunobiologico,
            Integer idVacina, LocalDate dataAplicacao, boolean transcricao, LocalDateTime dataRegistroNaFonte) {
        this(idRegistro, idDoseEsquema, codigoImunobiologico, null, idVacina, dataAplicacao, transcricao,
                dataRegistroNaFonte, null, null);
    }
}

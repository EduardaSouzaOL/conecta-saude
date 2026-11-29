package br.recife.conectasaude.vacinacao.servico;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.reset;

import br.recife.conectasaude.vacinacao.BancoDeTeste;
import br.recife.conectasaude.vacinacao.api.Respostas;
import br.recife.conectasaude.vacinacao.dados.Pessoa;
import br.recife.conectasaude.vacinacao.dados.PessoaRepository;
import br.recife.conectasaude.vacinacao.fonte.FonteRegistrosVacinacao;
import br.recife.conectasaude.vacinacao.fonte.RegistroVacinacao;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

/**
 * Uma fonte externa (RNDS) não conhece nada do banco local: nem id do registro, nem a dose do
 * calendário. Para os mesmos registros, a resposta tem de ser igual à do espelho.
 */
class FonteSemIdLocalTest extends BancoDeTeste {

    @MockitoSpyBean FonteRegistrosVacinacao fonte;
    @Autowired SituacaoVacinalService situacao;
    @Autowired PessoaRepository pessoas;

    @Test
    void mesmaRespostaSemIdLocalNemDeParaPronto() {
        List<Integer> ids = pessoas.findAll().stream().map(Pessoa::getId).toList();
        List<Respostas.SituacaoVacinal> situacoes = ids.stream().map(situacao::situacao).toList();
        List<Respostas.ListaRegistros> historicos = ids.stream().map(situacao::registros).toList();

        doAnswer(chamada -> {
            @SuppressWarnings("unchecked")
            List<RegistroVacinacao> doEspelho = (List<RegistroVacinacao>) chamada.callRealMethod();
            return doEspelho.stream().map(FonteSemIdLocalTest::comoNaRnds).toList();
        }).when(fonte).buscarPorPessoa(any());

        List<String> diferentes = new ArrayList<>();
        for (int i = 0; i < ids.size(); i++) {
            if (!situacao.situacao(ids.get(i)).equals(situacoes.get(i))
                    || !situacao.registros(ids.get(i)).equals(historicos.get(i))) {
                diferentes.add("pessoa " + ids.get(i));
            }
        }
        reset(fonte);

        assertThat(ids).hasSizeGreaterThan(400);
        assertThat(diferentes).isEmpty();
    }

    private static RegistroVacinacao comoNaRnds(RegistroVacinacao r) {
        return new RegistroVacinacao(r.identificadorExterno(), null, r.codigoImunobiologico(), r.codigoDose(),
                r.codigoEstrategia(), r.dataAplicacao(), r.lote(), r.dataValidadeLote(), r.codigoFabricante(),
                r.codigoVia(), r.codigoLocalAplicacao(), r.cnesEstabelecimento(), r.fontePrimaria(),
                r.dataRegistroNaFonte());
    }
}

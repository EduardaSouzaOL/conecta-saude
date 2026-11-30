package br.recife.conectasaude.vacinacao.servico;

import br.recife.conectasaude.vacinacao.api.Respostas;
import br.recife.conectasaude.vacinacao.api.TratadorDeErros.NaoEncontradoException;
import br.recife.conectasaude.vacinacao.dados.Pessoa;
import br.recife.conectasaude.vacinacao.dados.PessoaRepository;
import br.recife.conectasaude.vacinacao.dados.Vacina;
import br.recife.conectasaude.vacinacao.dados.VacinaRepository;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDDocumentInformation;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Service;

/**
 * Carteira de vacinação em PDF (RF09, D22) e comprovante de uma vacina (D28), gerados na hora e não
 * guardados (RNF05).
 *
 * <p>Trazem nome, data de nascimento e as doses registradas, da mais recente para a mais antiga. Não
 * trazem CPF, CNS, CID nem dado do profissional (RNF04). Dizem que não substituem o documento oficial e,
 * nos perfis dev e test, que os dados são sintéticos.
 */
@Service
public class CarteiraPdfService {

    static final String NAO_SUBSTITUI = "Este documento não substitui o documento oficial do Ministério da Saúde "
            + "(Meu SUS Digital). Confirme sempre na unidade de saúde.";
    static final String DADOS_SINTETICOS = "Ambiente de demonstração: os dados são sintéticos (fictícios).";
    static final String SEM_REGISTROS = "Ainda não há doses registradas.";

    private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final String NAO_INFORMADA = "Não informada";
    private static final String NAO_INFORMADO = "Não informado";
    private static final List<FolhaPdf.Coluna> COLUNAS = List.of(
            new FolhaPdf.Coluna("Data", 58),
            new FolhaPdf.Coluna("Vacina", 108),
            new FolhaPdf.Coluna("Dose", 60),
            new FolhaPdf.Coluna("Lote", 72),
            new FolhaPdf.Coluna("Fabricante", 90),
            new FolhaPdf.Coluna("Unidade de saúde", FolhaPdf.LARGURA - 388));

    private final PessoaRepository pessoas;
    private final VacinaRepository vacinas;
    private final SituacaoVacinalService situacao;
    private final Clock relogio;
    private final boolean dadosSinteticos;

    public CarteiraPdfService(PessoaRepository pessoas, VacinaRepository vacinas, SituacaoVacinalService situacao,
            Clock relogio, Environment ambiente) {
        this.pessoas = pessoas;
        this.vacinas = vacinas;
        this.situacao = situacao;
        this.relogio = relogio;
        this.dadosSinteticos = ambiente.acceptsProfiles(Profiles.of("dev", "test"));
    }

    public byte[] gerar(int idPessoa) {
        return documento("Carteira de vacinação", null, idPessoa, situacao.registros(idPessoa).registros());
    }

    /** Só as doses registradas daquela vacina; sem nenhuma, não há o que comprovar (404). */
    public byte[] comprovante(int idPessoa, int idVacina) {
        Vacina vacina = vacinas.findById(idVacina).orElseThrow(NaoEncontradoException::new);
        List<Respostas.RegistroVacinacao> registros = situacao.registros(idPessoa, idVacina).registros();
        if (registros.isEmpty()) {
            throw new NaoEncontradoException();
        }
        return documento("Comprovante de vacina", vacina.getNome(), idPessoa, registros);
    }

    private byte[] documento(String titulo, String subtitulo, int idPessoa,
            List<Respostas.RegistroVacinacao> semOrdem) {
        Pessoa pessoa = pessoas.findById(idPessoa).orElseThrow(NaoEncontradoException::new);
        List<Respostas.RegistroVacinacao> registros = new ArrayList<>(semOrdem);
        registros.sort(Comparator.comparing(Respostas.RegistroVacinacao::dataAplicacao,
                Comparator.nullsLast(Comparator.reverseOrder())));
        try (PDDocument pdf = new PDDocument(); ByteArrayOutputStream saida = new ByteArrayOutputStream()) {
            PDDocumentInformation info = new PDDocumentInformation();
            info.setTitle(subtitulo == null ? titulo : titulo + " · " + subtitulo);
            info.setCreator("Conecta Recife · Minha vacinação");
            pdf.setDocumentInformation(info);
            try (FolhaPdf folha = new FolhaPdf(pdf)) {
                folha.titulo(titulo, subtitulo);
                folha.identificacao(List.of(
                        new FolhaPdf.Campo("Nome", pessoa.getNome(), 0.56f),
                        new FolhaPdf.Campo("Data de nascimento", DATA.format(pessoa.getDataNascimento()), 0.22f),
                        new FolhaPdf.Campo("Data de emissão", DATA.format(LocalDate.now(relogio)), 0.22f)));
                folha.secao("Doses registradas");
                if (registros.isEmpty()) {
                    folha.paragrafo(SEM_REGISTROS);
                } else {
                    folha.tabela(COLUNAS, registros.stream().map(CarteiraPdfService::linha).toList());
                }
                folha.rodape(dadosSinteticos ? List.of(NAO_SUBSTITUI, DADOS_SINTETICOS) : List.of(NAO_SUBSTITUI));
            }
            pdf.save(saida);
            return saida.toByteArray();
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    private static List<FolhaPdf.Celula> linha(Respostas.RegistroVacinacao r) {
        String vacina = r.vacina() != null ? r.vacina().nome()
                : r.imunobiologico() != null && r.imunobiologico().sigla() != null ? r.imunobiologico().sigla()
                : "Vacina";
        return List.of(
                new FolhaPdf.Celula(r.dataAplicacao() == null ? NAO_INFORMADA : DATA.format(r.dataAplicacao())),
                new FolhaPdf.Celula(vacina, r.transcricao() ? "Transcrição do cartão físico" : null),
                new FolhaPdf.Celula(r.dose() == null || r.dose().descricao() == null ? NAO_INFORMADA
                        : r.dose().descricao()),
                new FolhaPdf.Celula(r.lote() == null ? NAO_INFORMADO : r.lote()),
                new FolhaPdf.Celula(r.fabricante() == null ? NAO_INFORMADO : r.fabricante().nome()),
                new FolhaPdf.Celula(r.unidade() == null ? NAO_INFORMADA : r.unidade().nome()));
    }
}

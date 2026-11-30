package br.recife.conectasaude.vacinacao.servico;

import java.awt.Color;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;

/**
 * Desenho dos PDFs do app em A4: faixa com as marcas, título, quadro de identificação, tabela com
 * cabeçalho repetido a cada página e rodapé numerado. Não sabe o que é uma dose.
 */
final class FolhaPdf implements AutoCloseable {

    /** Um dado do quadro de identificação; {@code parte} é a fração da largura que ele ocupa. */
    record Campo(String rotulo, String valor, float parte) { }

    record Coluna(String titulo, float largura) { }

    /** Texto de uma célula e, opcionalmente, uma observação menor embaixo dele. */
    record Celula(String texto, String nota) {
        Celula(String texto) {
            this(texto, null);
        }
    }

    private static final PDType1Font NORMAL = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
    private static final PDType1Font NEGRITO = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);

    // as cores do front (estilos.css)
    private static final Color AZUL = new Color(0x154BA8);
    private static final Color TEAL = new Color(0x0D7F86);
    private static final Color TEXTO = new Color(0x1D2939);
    private static final Color SUAVE = new Color(0x4A5567);
    private static final Color LINHA = new Color(0xC9D1DE);
    private static final Color FUNDO = new Color(0xEEF3FB);

    private static final float MARGEM = 40;
    static final float LARGURA = PDRectangle.A4.getWidth() - 2 * MARGEM;
    private static final float ALTURA = PDRectangle.A4.getHeight();
    private static final float FAIXA = 76;
    /** Abaixo disto fica só o rodapé. */
    private static final float PISO = 88;
    private static final float ENTRELINHA = 1.3f;
    private static final float FOLGA = 5;
    private static final float CORPO = 8.5f;
    private static final float MIUDO = 7.5f;

    private final PDDocument pdf;
    private final PDImageXObject logo;
    private final PDImageXObject brasao;
    private PDPageContentStream conteudo;
    private float y;

    FolhaPdf(PDDocument pdf) throws IOException {
        this.pdf = pdf;
        this.logo = imagem("conecta-recife.png");
        this.brasao = imagem("brasao-recife.png");
        novaPagina();
    }

    void titulo(String titulo, String subtitulo) throws IOException {
        y -= 20;
        y = escrever(titulo, NEGRITO, 20, TEXTO, MARGEM, y, LARGURA);
        if (subtitulo != null) {
            y = escrever(subtitulo, NEGRITO, 13, TEAL, MARGEM, y - 2, LARGURA);
        }
    }

    void identificacao(List<Campo> campos) throws IOException {
        float linhas = 1;
        for (Campo c : campos) {
            linhas = Math.max(linhas, quebrar(c.valor(), NEGRITO, 11, c.parte() * LARGURA - 24).size());
        }
        float altura = 30 + linhas * 11 * ENTRELINHA;
        y -= 14 + altura;
        retangulo(MARGEM, y, LARGURA, altura, FUNDO);
        retangulo(MARGEM, y, 3, altura, AZUL);
        float x = MARGEM;
        for (Campo c : campos) {
            float largura = c.parte() * LARGURA;
            escrever(c.rotulo(), NORMAL, MIUDO, SUAVE, x + 14, y + altura - 8, largura - 24);
            escrever(c.valor(), NEGRITO, 11, TEXTO, x + 14, y + altura - 22, largura - 24);
            x += largura;
        }
    }

    void secao(String texto) throws IOException {
        y = escrever(texto, NEGRITO, 12, AZUL, MARGEM, y - 18, LARGURA) - 6;
    }

    void paragrafo(String texto) throws IOException {
        y = escrever(texto, NORMAL, 10, TEXTO, MARGEM, y, LARGURA);
    }

    void tabela(List<Coluna> colunas, List<List<Celula>> linhas) throws IOException {
        List<Celula> cabecalho = colunas.stream().map(c -> new Celula(c.titulo())).toList();
        linha(colunas, cabecalho, true);
        for (List<Celula> celulas : linhas) {
            if (y - altura(colunas, celulas, NORMAL) < PISO) {
                novaPagina();
                y -= 16;
                linha(colunas, cabecalho, true);
            }
            linha(colunas, celulas, false);
        }
    }

    /** Fecha o documento escrevendo, em todas as páginas, os avisos e o número da página. */
    void rodape(List<String> avisos) throws IOException {
        conteudo.close();
        int total = pdf.getNumberOfPages();
        for (int n = 0; n < total; n++) {
            conteudo = new PDPageContentStream(pdf, pdf.getPage(n), PDPageContentStream.AppendMode.APPEND, true, true);
            retangulo(MARGEM, 70, LARGURA, 0.8f, LINHA);
            float base = 66;
            for (String aviso : avisos) {
                base = escrever(aviso, NORMAL, MIUDO, SUAVE, MARGEM, base, LARGURA) - 2;
            }
            String pagina = "Página " + (n + 1) + " de " + total;
            escrever(pagina, NORMAL, MIUDO, SUAVE, MARGEM + LARGURA - largura(pagina, NORMAL, MIUDO), 30, LARGURA);
            conteudo.close();
        }
        conteudo = null;
    }

    @Override
    public void close() throws IOException {
        if (conteudo != null) {
            conteudo.close();
        }
    }

    private void novaPagina() throws IOException {
        if (conteudo != null) {
            conteudo.close();
        }
        PDPage pagina = new PDPage(PDRectangle.A4);
        pdf.addPage(pagina);
        conteudo = new PDPageContentStream(pdf, pagina);
        retangulo(0, ALTURA - FAIXA, PDRectangle.A4.getWidth(), FAIXA, AZUL);
        retangulo(0, ALTURA - FAIXA - 4, PDRectangle.A4.getWidth(), 4, TEAL);
        desenhar(logo, MARGEM, 34);
        float lado = 44;
        desenhar(brasao, MARGEM + LARGURA - lado * brasao.getWidth() / brasao.getHeight(), lado);
        y = ALTURA - FAIXA - 4;
    }

    /** Desenha a imagem centrada na altura da faixa. */
    private void desenhar(PDImageXObject imagem, float x, float altura) throws IOException {
        float largura = altura * imagem.getWidth() / imagem.getHeight();
        conteudo.drawImage(imagem, x, ALTURA - (FAIXA + altura) / 2, largura, altura);
    }

    private PDImageXObject imagem(String nome) throws IOException {
        // copiadas de frontend/src/assets no build (pom.xml): as marcas têm um lugar só
        try (InputStream entrada = FolhaPdf.class.getResourceAsStream("/pdf/" + nome)) {
            if (entrada == null) {
                throw new IllegalStateException("Imagem do PDF ausente: " + nome);
            }
            return PDImageXObject.createFromByteArray(pdf, entrada.readAllBytes(), nome);
        }
    }

    private float altura(List<Coluna> colunas, List<Celula> celulas, PDType1Font fonte) throws IOException {
        float maior = 0;
        for (int i = 0; i < colunas.size(); i++) {
            float largura = colunas.get(i).largura() - 2 * FOLGA;
            Celula c = celulas.get(i);
            float altura = quebrar(c.texto(), fonte, CORPO, largura).size() * CORPO * ENTRELINHA;
            if (c.nota() != null) {
                altura += quebrar(c.nota(), NORMAL, MIUDO, largura).size() * MIUDO * ENTRELINHA;
            }
            maior = Math.max(maior, altura);
        }
        return maior + 2 * FOLGA;
    }

    private void linha(List<Coluna> colunas, List<Celula> celulas, boolean cabecalho) throws IOException {
        PDType1Font fonte = cabecalho ? NEGRITO : NORMAL;
        float altura = altura(colunas, celulas, fonte);
        y -= altura;
        if (cabecalho) {
            retangulo(MARGEM, y, LARGURA, altura, FUNDO);
        }
        float x = MARGEM;
        for (int i = 0; i < colunas.size(); i++) {
            float largura = colunas.get(i).largura();
            Celula c = celulas.get(i);
            float base = escrever(c.texto(), fonte, CORPO, cabecalho ? AZUL : TEXTO, x + FOLGA, y + altura - FOLGA,
                    largura - 2 * FOLGA);
            if (c.nota() != null) {
                escrever(c.nota(), NORMAL, MIUDO, SUAVE, x + FOLGA, base, largura - 2 * FOLGA);
            }
            conteudo.setStrokingColor(LINHA);
            conteudo.setLineWidth(0.6f);
            conteudo.addRect(x, y, largura, altura);
            conteudo.stroke();
            x += largura;
        }
    }

    private void retangulo(float x, float base, float largura, float altura, Color cor) throws IOException {
        conteudo.setNonStrokingColor(cor);
        conteudo.addRect(x, base, largura, altura);
        conteudo.fill();
    }

    /** Escreve a partir de {@code topo}, quebrando na largura; devolve a altura onde o texto acabou. */
    private float escrever(String texto, PDType1Font fonte, float tamanho, Color cor, float x, float topo,
            float largura) throws IOException {
        float base = topo;
        for (String parte : quebrar(texto, fonte, tamanho, largura)) {
            base -= tamanho * ENTRELINHA;
            conteudo.beginText();
            conteudo.setNonStrokingColor(cor);
            conteudo.setFont(fonte, tamanho);
            // a linha de base fica um pouco acima do fim da entrelinha, para caber o "g" e o "ç"
            conteudo.newLineAtOffset(x, base + tamanho * 0.25f);
            conteudo.showText(parte);
            conteudo.endText();
        }
        return base;
    }

    private static List<String> quebrar(String texto, PDType1Font fonte, float tamanho, float largura)
            throws IOException {
        List<String> linhas = new ArrayList<>();
        String atual = "";
        // quebra depois de espaço ou de barra ("Bio-Manguinhos/Fiocruz")
        for (String trecho : seguro(texto, fonte).split("(?<=[ /])")) {
            if (largura((atual + trecho).stripTrailing(), fonte, tamanho) <= largura) {
                atual += trecho;
                continue;
            }
            if (!atual.isEmpty()) {
                linhas.add(atual.stripTrailing());
            }
            // trecho maior que o espaço (um lote comprido): parte no meio
            atual = trecho;
            while (atual.length() > 1 && largura(atual.stripTrailing(), fonte, tamanho) > largura) {
                int fim = atual.length() - 1;
                while (fim > 1 && largura(atual.substring(0, fim), fonte, tamanho) > largura) {
                    fim--;
                }
                linhas.add(atual.substring(0, fim));
                atual = atual.substring(fim);
            }
        }
        linhas.add(atual.stripTrailing());
        return linhas;
    }

    private static float largura(String texto, PDType1Font fonte, float tamanho) throws IOException {
        return fonte.getStringWidth(texto) / 1000 * tamanho;
    }

    /** Troca caractere que a fonte padrão não tem por "?" (o PDF nunca quebra por causa de um nome). */
    private static String seguro(String texto, PDType1Font fonte) {
        StringBuilder s = new StringBuilder();
        texto.codePoints().forEach(c -> {
            String ch = new String(Character.toChars(c));
            try {
                fonte.encode(ch);
                s.append(ch);
            } catch (IOException | IllegalArgumentException ex) {
                s.append('?');
            }
        });
        return s.toString();
    }
}

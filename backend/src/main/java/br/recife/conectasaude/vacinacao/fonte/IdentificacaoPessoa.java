package br.recife.conectasaude.vacinacao.fonte;

/**
 * Como uma fonte externa reconhece a pessoa. Guarda só números; um valor com tamanho errado vira
 * {@code null}. Uma fonte pode conhecer a pessoa por um ou pelo outro, por isso vão os dois.
 *
 * @param cpf 11 dígitos
 * @param cns 15 dígitos
 */
public record IdentificacaoPessoa(String cpf, String cns) {

    public IdentificacaoPessoa {
        cpf = digitos(cpf, 11);
        cns = digitos(cns, 15);
    }

    private static String digitos(String valor, int tamanho) {
        if (valor == null) {
            return null;
        }
        String numero = valor.replaceAll("\\D", "");
        return numero.length() == tamanho ? numero : null;
    }
}

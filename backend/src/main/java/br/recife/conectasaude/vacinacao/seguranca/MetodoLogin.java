package br.recife.conectasaude.vacinacao.seguranca;

/**
 * Como a pessoa entrou no Conecta Recife (D22). A carteira em PDF só fica disponível com
 * {@link #GOV_BR}; a ouvidoria vale para qualquer login (D27). O nível de conta gov.br exigido
 * ainda está [provisório].
 */
public enum MetodoLogin {
    GOV_BR,
    EMAIL,
    OUTRO
}

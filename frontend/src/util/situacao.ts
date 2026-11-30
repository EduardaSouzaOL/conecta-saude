import type { DoseNaTrilha, EstadoDose, StatusAba, VacinaSituacao } from '../api/tipos';
import { dataBr } from './datas';
import { capitalizar, concordar } from './texto';

/**
 * As quatro abas (contrato, StatusAbaVacina): único dono dos rótulos, cores e textos de cada uma.
 * Em qual aba a vacina entra é decisão da API; vacina sem liberação é "ainda não disponível" (RN03).
 */
export const ABAS: Record<StatusAba, { aba: string; resumo: string; cor: string; slug: string; intro: string; vazio: string }> = {
  ATRASADA: {
    aba: 'Atrasada', resumo: 'Atrasadas', cor: 'atrasada', slug: 'atrasadas',
    intro: 'A data recomendada de doses destas vacinas já passou. Quando puder, vá a uma unidade de saúde para colocar em dia.',
    vazio: 'Nenhuma vacina atrasada. Que bom!',
  },
  PODE_TOMAR: {
    aba: 'Já posso tomar', resumo: 'Disponíveis', cor: 'pode', slug: 'ja-pode-tomar',
    intro: 'Estas vacinas já podem ser tomadas. Vacina é porta aberta: pode ser em qualquer unidade de saúde.',
    vazio: 'Nenhuma vacina para tomar agora.',
  },
  EM_DIA: {
    aba: 'Em dia', resumo: 'Em dia', cor: 'emdia', slug: 'em-dia',
    intro: 'Vacinas em dia, com as doses registradas.',
    vazio: 'Ainda não há vacinas em dia.',
  },
  PROXIMAS: {
    aba: 'Próximas', resumo: 'Próximas', cor: 'proxima', slug: 'proximas',
    intro: 'Estas vacinas ainda não estão disponíveis, pela idade ou pelo intervalo entre as doses.',
    vazio: 'Nenhuma vacina prevista para depois.',
  },
};

export const ORDEM_ABAS: StatusAba[] = ['ATRASADA', 'PODE_TOMAR', 'EM_DIA', 'PROXIMAS'];

export function abaDoSlug(slug: string | null): StatusAba {
  return ORDEM_ABAS.find((s) => ABAS[s].slug === slug) ?? 'ATRASADA';
}

/**
 * Vacinas de uma aba, na ordem da API. As de prazo encerrado vêm à parte (RULE-02): não contam no
 * resumo (RULE-03) e só aparecem em "Converse na unidade".
 */
export function vacinasDaAba(vacinas: VacinaSituacao[], aba: StatusAba) {
  const daAba = vacinas.filter((v) => v.statusAba === aba);
  return {
    noPrazo: daAba.filter((v) => v.subsecaoAtrasada !== 'PRAZO_ENCERRADO'),
    encerradas: daAba.filter((v) => v.subsecaoAtrasada === 'PRAZO_ENCERRADO'),
  };
}

export function primeiraAbaComVacina(vacinas: VacinaSituacao[]): StatusAba {
  return ORDEM_ABAS.find((s) => vacinasDaAba(vacinas, s).noPrazo.length > 0) ?? 'ATRASADA';
}

export const ESTADOS: Record<EstadoDose, { cor: string }> = {
  TOMADA: { cor: 'emdia' },
  ATRASADA: { cor: 'atrasada' },
  DISPONIVEL: { cor: 'pode' },
  AGUARDANDO: { cor: 'proxima' },
  PRAZO_ENCERRADO: { cor: 'proxima' },
};

/** Rótulo da dose pelo estado, com concordância ("atrasado" para reforço). */
export function rotuloDose({ estado, nomeDose }: Pick<DoseNaTrilha, 'estado' | 'nomeDose'>): string {
  switch (estado) {
    case 'TOMADA':
      return concordar(nomeDose, 'Tomada', 'Tomado');
    case 'ATRASADA':
      return concordar(nomeDose, 'Atrasada', 'Atrasado');
    case 'DISPONIVEL':
      return 'Já pode tomar';
    case 'AGUARDANDO':
      return 'Ainda não disponível';
    case 'PRAZO_ENCERRADO':
      return 'Converse na unidade';
  }
}

const AVALIAR_NA_UNIDADE = 'Na unidade, o profissional vê se ainda é preciso tomar.';

/** Frase curta que explica a dose, para o cartão e o detalhe. */
export function explicacaoDose(dose: DoseNaTrilha): string {
  const nome = capitalizar(dose.nomeDose);
  const tomada = concordar(dose.nomeDose, 'tomada', 'tomado');
  switch (dose.estado) {
    case 'ATRASADA':
      return `${nome} era ${concordar(dose.nomeDose, 'recomendada', 'recomendado')} em ${dataBr(dose.dataRecomendada)}. Procure uma unidade de saúde para colocar em dia.`;
    case 'DISPONIVEL':
      return `${nome} já pode ser ${tomada}.` + (dose.dataRecomendada ? ` O ideal é tomar até ${dataBr(dose.dataRecomendada)}.` : '');
    case 'TOMADA':
      return dose.registro ? `${nome} ${tomada} em ${dataBr(dose.registro.dataAplicacao)}.` : `${nome} em dia.`;
    case 'AGUARDANDO':
      return dose.dataDisponivel
        ? `${nome} fica disponível a partir de ${dataBr(dose.dataDisponivel)}.`
        : `${nome} fica disponível depois que a dose anterior for registrada.`;
    case 'PRAZO_ENCERRADO':
      return `A idade indicada para esta dose já passou. ${AVALIAR_NA_UNIDADE}`;
  }
}

/** Frase do cartão da vacina. */
export function fraseDaVacina(v: VacinaSituacao): string {
  if (v.subsecaoAtrasada === 'PRAZO_ENCERRADO') {
    return `A idade indicada já passou. ${AVALIAR_NA_UNIDADE}`;
  }
  const ultima = v.dataUltimaDose ? `Última dose registrada em ${dataBr(v.dataUltimaDose)}.` : '';
  const proxima = v.proximaDataDisponivel ? `Próxima dose liberada no dia ${dataBr(v.proximaDataDisponivel)}.` : '';
  switch (v.statusAba) {
    case 'ATRASADA': {
      // a data prevista tem linha própria no cartão (dataPrevistaAtraso)
      const frase = 'Esta vacina está atrasada. Procure uma unidade de saúde para colocar em dia.';
      // vacina periódica não tem trilha de doses: a última dose é o que há para contar
      return v.trilhaDoses.length > 0 ? frase : `${frase} ${ultima}`.trim();
    }
    case 'PODE_TOMAR': {
      const doses = v.trilhaDoses.filter((d) => d.estado === 'DISPONIVEL').map(explicacaoDose);
      return doses.length > 0 ? doses.join(' ') : `Esta vacina já pode ser tomada. ${ultima}`.trim();
    }
    case 'EM_DIA': {
      const situacao =
        v.trilhaDoses.length > 0 && v.trilhaDoses.every((d) => d.estado === 'TOMADA')
          ? 'Todas as doses desta vacina estão registradas.'
          : ultima || ABAS.EM_DIA.intro;
      return `${situacao} ${proxima}`.trim();
    }
    case 'PROXIMAS':
      return proxima || 'A próxima dose fica disponível depois que a dose anterior for registrada.';
  }
}

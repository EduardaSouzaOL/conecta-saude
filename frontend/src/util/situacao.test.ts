import { describe, expect, it } from 'vitest';
import type { DoseNaTrilha, EstadoDose, VacinaSituacao } from '../api/tipos';
import { abaDoSlug, explicacaoDose, fraseDaVacina, primeiraAbaComVacina, rotuloDose, vacinasDaAba } from './situacao';
import { dataBr, idade } from './datas';

const dose = (extra: Partial<DoseNaTrilha>): DoseNaTrilha => ({
  idDose: 1,
  idEsquema: 1,
  numeroDose: 1,
  nomeDose: '2ª dose',
  descricao: '4 meses',
  estado: 'ATRASADA',
  dataRecomendada: '2026-03-01',
  dataDisponivel: '2026-02-01',
  registro: null,
  orientacoes: [],
  ...extra,
});

const vacina = (extra: Partial<VacinaSituacao>): VacinaSituacao => ({
  vacina: { id: 1, nome: 'BCG' },
  idEsquema: 1,
  nomeEsquema: 'BCG',
  tipoEsquema: 'DOSES',
  statusAba: 'ATRASADA',
  subsecaoAtrasada: 'AINDA_POSSO_TOMAR',
  etapaAtual: 0,
  totalEtapas: 1,
  trilhaDoses: [dose({})],
  dataUltimaDose: null,
  periodicidadeTexto: null,
  dataPrevistaAtraso: null,
  proximaDataDisponivel: null,
  podeVerOndeTomar: true,
  temComprovante: false,
  ...extra,
});

const ESTADOS: EstadoDose[] = ['TOMADA', 'ATRASADA', 'DISPONIVEL', 'AGUARDANDO', 'PRAZO_ENCERRADO'];

describe('textos da situação (RNF01)', () => {
  it('concorda com o gênero do nome da dose', () => {
    expect(rotuloDose(dose({}))).toBe('Atrasada');
    expect(rotuloDose(dose({ nomeDose: '1º reforço' }))).toBe('Atrasado');
    expect(rotuloDose(dose({ estado: 'TOMADA', nomeDose: 'reforço' }))).toBe('Tomado');
    expect(rotuloDose(dose({ estado: 'AGUARDANDO' }))).toBe('Ainda não disponível');
  });

  it('explica cada estado em linguagem simples', () => {
    expect(explicacaoDose(dose({}))).toBe('2ª dose era recomendada em 01/03/2026. Procure uma unidade de saúde para colocar em dia.');
    expect(explicacaoDose(dose({ estado: 'DISPONIVEL', nomeDose: '1º reforço' }))).toBe(
      '1º reforço já pode ser tomado. O ideal é tomar até 01/03/2026.',
    );
    expect(explicacaoDose(dose({ estado: 'AGUARDANDO', dataDisponivel: null }))).toBe(
      '2ª dose fica disponível depois que a dose anterior for registrada.',
    );
    expect(
      explicacaoDose(dose({ estado: 'TOMADA', registro: { idRegistro: 'SIM-1', dataAplicacao: '2026-01-10', transcricao: false, unidade: null } })),
    ).toBe('2ª dose tomada em 10/01/2026.');
  });

  it('nunca diz "não posso tomar" (RN03)', () => {
    for (const estado of ESTADOS) {
      expect(explicacaoDose(dose({ estado })).toLowerCase()).not.toContain('não pode');
      expect(rotuloDose(dose({ estado })).toLowerCase()).not.toContain('não posso');
    }
  });

  it('não promete data para vacina atrasada nem manda tomar a de prazo encerrado', () => {
    expect(fraseDaVacina(vacina({}))).toContain('Procure uma unidade de saúde');
    expect(fraseDaVacina(vacina({ subsecaoAtrasada: 'PRAZO_ENCERRADO' }))).toContain('o profissional vê se ainda é preciso tomar');
  });

  it('vacina periódica, sem trilha, tem frase própria', () => {
    expect(
      fraseDaVacina(vacina({ tipoEsquema: 'PERIODICA', statusAba: 'EM_DIA', subsecaoAtrasada: null, trilhaDoses: [], dataUltimaDose: '2026-08-30' })),
    ).toBe('Última dose registrada em 30/08/2026.');
  });

  it('vacina periódica atrasada ou disponível fala dela, não de "doses"', () => {
    const periodica: Partial<VacinaSituacao> = { tipoEsquema: 'PERIODICA', trilhaDoses: [], subsecaoAtrasada: null, dataUltimaDose: '2016-08-30' };
    expect(fraseDaVacina(vacina({ ...periodica, statusAba: 'ATRASADA' }))).toBe(
      'Esta vacina está atrasada. Procure uma unidade de saúde para colocar em dia. Última dose registrada em 30/08/2016.',
    );
    expect(fraseDaVacina(vacina({ ...periodica, statusAba: 'PODE_TOMAR', dataUltimaDose: null }))).toBe('Esta vacina já pode ser tomada.');
  });

  it('vacina em dia mostra no cartão a data da próxima dose (tabela de categorias do Figma)', () => {
    const emDia: Partial<VacinaSituacao> = { statusAba: 'EM_DIA', subsecaoAtrasada: null, trilhaDoses: [], dataUltimaDose: '2026-08-30' };
    expect(fraseDaVacina(vacina({ ...emDia, proximaDataDisponivel: '2036-08-30' }))).toBe(
      'Última dose registrada em 30/08/2026. Próxima dose liberada no dia 30/08/2036.',
    );
    expect(fraseDaVacina(vacina(emDia))).toBe('Última dose registrada em 30/08/2026.');
  });

  it('prazo encerrado fica separado na aba', () => {
    const encerrada = vacina({ subsecaoAtrasada: 'PRAZO_ENCERRADO' });
    const noPrazo = vacina({ vacina: { id: 2, nome: 'VIP' } });
    expect(vacinasDaAba([encerrada, noPrazo], 'ATRASADA')).toEqual({ noPrazo: [noPrazo], encerradas: [encerrada] });
  });

  it('não abre na aba Atrasada por causa de vacina de prazo encerrado (RULE-02, RULE-03)', () => {
    const encerrada = vacina({ subsecaoAtrasada: 'PRAZO_ENCERRADO' });
    const disponivel = vacina({ vacina: { id: 2, nome: 'VIP' }, statusAba: 'PODE_TOMAR', subsecaoAtrasada: null });
    expect(primeiraAbaComVacina([encerrada, disponivel])).toBe('PODE_TOMAR');
  });

  it('aba desconhecida cai em atrasadas', () => {
    expect(abaDoSlug('proximas')).toBe('PROXIMAS');
    expect(abaDoSlug('xyz')).toBe('ATRASADA');
  });
});

describe('datas', () => {
  it('formata e calcula idade', () => {
    expect(dataBr('2026-11-24')).toBe('24/11/2026');
    expect(idade('2025-10-26', '2026-11-24')).toBe('12 meses');
    expect(idade('2000-11-01', '2026-11-24')).toBe('26 anos');
    expect(idade('2026-11-10', '2026-11-24')).toBe('menos de 1 mês');
  });
});

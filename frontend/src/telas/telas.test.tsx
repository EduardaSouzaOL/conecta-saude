import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dados from '../demo/dados.json';
import type { ListaLembretes, ListaUnidades, ListaPessoasDemo, Ouvidoria, SituacaoVacinal } from '../api/tipos';
import { renderizar } from '../teste/renderizar';
import { dataBr } from '../util/datas';

const respostas = (dados as unknown as { respostas: Record<string, unknown> }).respostas;
const situacao = (id: number) => respostas[`/v1/pessoas/${id}/situacao-vacinal`] as SituacaoVacinal;

describe('Início', () => {
  it('mostra o painel-resumo igual ao da API e troca para o dependente', async () => {
    renderizar('/');
    expect(await screen.findByText('Matheus Rocha Vasconcelos')).toBeInTheDocument();
    const resumo = await screen.findByRole('list', { name: 'Resumo das vacinas' });
    const r = situacao(115).resumoVacinas;
    expect(within(resumo).getByRole('link', { name: `${r.atrasadas} Atrasadas` })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: /Ana/ }));
    expect(await screen.findByText('Ana Melo Vasconcelos')).toBeInTheDocument();
    const r2 = situacao(116).resumoVacinas;
    expect(within(screen.getByRole('list', { name: 'Resumo das vacinas' })).getByRole('link', { name: `${r2.atrasadas} Atrasadas` })).toBeInTheDocument();
  });

  it('a home simulada do Conecta (demonstração) tem a marca no topo', async () => {
    renderizar('/conecta');
    expect(await screen.findByRole('img', { name: 'Conecta Recife' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Prefeitura do Recife' })).toBeInTheDocument();
  });

  it('fora da demonstração o módulo não desenha topo: quem desenha é o Conecta', async () => {
    renderizar('/');
    await screen.findByText('Matheus Rocha Vasconcelos');
    expect(screen.queryByRole('img', { name: 'Conecta Recife' })).toBeNull();
  });

  it.each([
    ['gov.br', 'dev-pessoa-115', 'button', /Baixar carteira em PDF/],
    ['e-mail', 'dev-pessoa-115-email', 'paragraph', /entre com a sua conta gov.br/],
  ])('com %s, o PDF (ou a explicação) fica dentro do cartão da carteira', async (_, token, papel, texto) => {
    const { container } = renderizar('/', token);
    await screen.findByText('Matheus Rocha Vasconcelos');
    const carteira = container.querySelector<HTMLElement>('.carteira')!;
    await waitFor(() => {
      const achados = within(carteira).getAllByRole(papel);
      expect(achados.some((e) => texto.test(e.textContent!))).toBe(true);
    });
  });

  it('sem login mostra a mensagem de sessão encerrada', async () => {
    renderizar('/', null);
    expect(await screen.findByText(/Entre de novo no Conecta Recife/)).toBeInTheDocument();
  });
});

describe('Minha vacinação', () => {
  it('mostra o aviso de regra em alinhamento e todos os avisos da API', async () => {
    renderizar('/vacinas?aba=atrasadas');
    await screen.findByRole('tabpanel');
    for (const a of situacao(115).avisos) {
      expect(screen.getByText(a.mensagem)).toBeInTheDocument();
    }
  });

  it('cada aba lista as vacinas que a API colocou nela', async () => {
    renderizar('/');
    await userEvent.click(await screen.findByRole('radio', { name: /Ana/ }));
    await userEvent.click(await screen.findByRole('link', { name: /Atrasadas/ }));
    const painel = await screen.findByRole('tabpanel');
    const nomes = within(painel).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    const atrasadas = situacao(116).vacinas.filter((v) => v.statusAba === 'ATRASADA');
    expect(atrasadas.length).toBeGreaterThan(0);
    expect(nomes.sort()).toEqual(atrasadas.map((v) => v.vacina.nome).sort());
    await userEvent.click(screen.getByRole('tab', { name: 'Já posso tomar' }));
    expect(screen.getByRole('tab', { name: 'Já posso tomar' })).toHaveAttribute('aria-selected', 'true');
  });

  it('a aba e o resumo se chamam "Próximas"', async () => {
    renderizar('/');
    const resumo = await screen.findByRole('list', { name: 'Resumo das vacinas' });
    const { proximas } = situacao(115).resumoVacinas;
    expect(within(resumo).getByRole('link', { name: `${proximas} Próximas` })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Próximas' })).toBeInTheDocument();
  });

  it('vacina atrasada mostra a data prevista em linha própria', async () => {
    renderizar('/vacinas?aba=atrasadas');
    await userEvent.click(await screen.findByRole('radio', { name: /Ana/ }));
    const v = situacao(116).vacinas.find((x) => x.statusAba === 'ATRASADA' && x.trilhaDoses.length > 0)!;
    const cartao = (await screen.findByRole('heading', { level: 3, name: v.vacina.nome })).closest('article')!;
    expect(within(cartao).getByText(`Prevista para ${dataBr(v.dataPrevistaAtraso!)}`)).toBeInTheDocument();
    expect(within(cartao).getByRole('link', { name: 'Ver detalhes' })).toBeInTheDocument();
  });

  it('"Ver documentos" baixa o comprovante só de quem tem dose registrada', async () => {
    const criar = vi.fn<(arquivo: Blob) => string>(() => 'blob:comprovante');
    Object.assign(URL, { createObjectURL: criar, revokeObjectURL: vi.fn() });
    const clique = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    renderizar('/vacinas?aba=atrasadas');
    await userEvent.click(await screen.findByRole('radio', { name: /Ana/ }));
    const atrasadas = situacao(116).vacinas.filter((v) => v.statusAba === 'ATRASADA');
    const com = atrasadas.find((v) => v.temComprovante)!;
    const cartao = async (nome: string) => (await screen.findByRole('heading', { level: 3, name: nome })).closest('article')!;
    await userEvent.click(within(await cartao(com.vacina.nome)).getByRole('button', { name: 'Ver documentos' }));
    await waitFor(() => expect(clique).toHaveBeenCalled());
    expect(await criar.mock.calls[0]![0].text()).toMatch(/^%PDF/);
    clique.mockRestore();
    await userEvent.click(screen.getByRole('tab', { name: 'Próximas' }));
    const sem = situacao(116).vacinas.find((v) => v.statusAba === 'PROXIMAS' && !v.temComprovante)!;
    expect(within(await cartao(sem.vacina.nome)).getByRole('button', { name: 'Ver documentos' })).toBeDisabled();
  });

  it('com e-mail, o comprovante pede a conta gov.br', async () => {
    renderizar('/vacinas?aba=atrasadas', 'dev-pessoa-115-email');
    await userEvent.click(await screen.findByRole('radio', { name: /Ana/ }));
    expect((await screen.findAllByText(/ver o comprovante, entre com a sua conta gov.br/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Ver documentos' })).toBeNull();
  });

  it('vacina que ainda não pode ser tomada tem o botão do mapa desabilitado', async () => {
    renderizar('/vacinas?aba=proximas');
    await userEvent.click(await screen.findByRole('radio', { name: /Ana/ }));
    const proximas = situacao(116).vacinas.filter((v) => v.statusAba === 'PROXIMAS');
    expect(proximas.length).toBeGreaterThan(0);
    await screen.findByRole('heading', { level: 3, name: proximas[0]!.vacina.nome });
    const botoes = screen.getAllByRole('button', { name: 'Veja onde tomar essa vacina' });
    expect(botoes).toHaveLength(proximas.length);
    for (const b of botoes) expect(b).toBeDisabled();
    expect(screen.queryByRole('link', { name: 'Veja onde tomar essa vacina' })).toBeNull();
    expect(screen.queryByText(/^Prevista para/)).toBeNull();
  });
});

describe('Detalhe da vacina', () => {
  it('mostra o protocolo da vacina e os avisos', async () => {
    const v = situacao(116).vacinas.find((x) => x.statusAba === 'ATRASADA')!;
    renderizar(`/vacinas/116/${v.vacina.id}`);
    expect(await screen.findByRole('heading', { level: 1, name: v.vacina.nome })).toBeInTheDocument();
    expect(screen.getByText(/Estas regras ainda estão em alinhamento/)).toBeInTheDocument();
    expect(screen.getByText('Protocolo')).toBeInTheDocument();
    expect(screen.getAllByText(/ - Atrasad/).length).toBeGreaterThan(0);
    expect(screen.getByText(/^Prevista para \d{2}\/\d{2}\/\d{4}$/)).toBeInTheDocument();
  });

  it('vacina que já pode ser tomada não mostra data de próxima dose', async () => {
    const v = situacao(115).vacinas.find((x) => x.statusAba === 'PODE_TOMAR')!;
    renderizar(`/vacinas/115/${v.vacina.id}`);
    expect(await screen.findByText('Protocolo')).toBeInTheDocument();
    expect(screen.queryByText(/Próxima dose liberada/)).toBeNull();
  });

  it('não mostra dados de quem não é da família (403)', async () => {
    renderizar('/vacinas/5/1');
    expect(await screen.findByText('Você não tem acesso aos dados desta pessoa.')).toBeInTheDocument();
  });
});

describe('Postos sem estoque (D28)', () => {
  const ESTOQUE = /Disponibilidade|Em falta|Sem a vacina|Vacinas nesta unidade|Sem informação/;

  it.each(['/mapa', '/mapa?vacina=4'])('%s mostra todos os postos, sem filtro nem estoque', async (rota) => {
    const { container } = renderizar(rota);
    const { unidades } = respostas['/v1/unidades'] as ListaUnidades;
    expect(await screen.findByText(`${unidades.length} postos`)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Onde vacinar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Filtrar/ })).toBeNull();
    expect(container.textContent).not.toMatch(ESTOQUE);
  });

  it('a unidade e o detalhe da vacina não falam de estoque', async () => {
    const unidade = renderizar('/unidades/9');
    expect(await screen.findByRole('link', { name: /Ver o caminho/ })).toBeInTheDocument();
    expect(unidade.container.textContent).not.toMatch(ESTOQUE);
    unidade.unmount();
    const v = situacao(116).vacinas.find((x) => x.statusAba === 'ATRASADA')!;
    const detalhe = renderizar(`/vacinas/116/${v.vacina.id}`);
    expect(await screen.findByRole('link', { name: 'Veja onde tomar essa vacina' })).toHaveAttribute('href', '/mapa');
    expect(detalhe.container.textContent).not.toMatch(ESTOQUE);
  });
});

describe('Atualizar a caderneta', () => {
  it('usa o prazo que a API informa, sem outro número na tela', async () => {
    const { container } = renderizar('/atualizar-caderneta');
    const aviso = situacao(115).avisos.find((a) => a.codigo === 'ATRASO_REGISTRO')!;
    expect(await screen.findByText(aviso.mensagem)).toBeInTheDocument();
    expect(container.textContent).not.toContain('14 dias');
  });
});

describe('Carteira em PDF só com gov.br (D22)', () => {
  it('com gov.br: botão do PDF', async () => {
    renderizar('/');
    expect(await screen.findByRole('button', { name: /Baixar carteira em PDF/ })).toBeInTheDocument();
  });

  it('com e-mail: explica o gov.br, sem botão', async () => {
    renderizar('/', 'dev-pessoa-115-email');
    expect(await screen.findByText(/baixar a carteira em PDF, entre com a sua conta gov.br/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Baixar carteira/ })).toBeNull();
  });

  it('baixa o PDF que a API devolve', async () => {
    const criar = vi.fn<(arquivo: Blob) => string>(() => 'blob:carteira');
    Object.assign(URL, { createObjectURL: criar, revokeObjectURL: vi.fn() });
    const clique = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    renderizar('/');
    await userEvent.click(await screen.findByRole('button', { name: /Baixar carteira em PDF/ }));
    await waitFor(() => expect(clique).toHaveBeenCalled());
    expect(await criar.mock.calls[0]![0].text()).toMatch(/^%PDF/);
    clique.mockRestore();
  });
});

describe('Ouvidoria', () => {
  it.each([
    ['gov.br', 'dev-pessoa-115'],
    ['e-mail', 'dev-pessoa-115-email'],
    ['nenhum login', null],
  ])('com %s, mostra os canais da API', async (_, token) => {
    renderizar('/ouvidoria', token);
    for (const c of (respostas['/v1/ouvidoria'] as Ouvidoria).canais) {
      expect(await screen.findByRole('heading', { name: c.nome })).toBeInTheDocument();
    }
  });
});

describe('Lembretes', () => {
  it('lista todos os lembretes da API, com o texto da API', async () => {
    renderizar('/lembretes');
    const lista = respostas['eu:115 /v1/eu/lembretes'] as ListaLembretes;
    await screen.findByText(lista.lembretes[0]!.titulo);
    expect(screen.getAllByRole('article')).toHaveLength(lista.lembretes.length);
  });
});

describe('Histórico', () => {
  it('lista os registros da pessoa', async () => {
    renderizar('/historico');
    await waitFor(() => expect(screen.getAllByText(/Lote/).length).toBeGreaterThan(0));
  });
});

describe('Privacidade e linguagem', () => {
  it.each(['/', '/vacinas?aba=atrasadas', '/vacinas?aba=proximas', '/lembretes', '/historico', '/ouvidoria'])(
    '%s não tem "não posso tomar" nem CID',
    async (rota) => {
      const { container } = renderizar(rota);
      await screen.findAllByRole('heading', { level: 1 });
      await waitFor(() => expect(container.querySelector('.spinner')).toBeNull());
      const texto = container.textContent!.toLowerCase();
      expect(texto).not.toContain('não posso tomar');
      expect(texto).not.toMatch(/\bcid\b/);
    },
  );
});

describe('Entrada da demonstração', () => {
  it('lista as pessoas que a API indica e mostra a home do Conecta com a vacina em destaque', async () => {
    renderizar('/entrar', null);
    const { pessoas } = respostas['/v1/demo/pessoas'] as ListaPessoasDemo;
    for (const p of pessoas) expect(await screen.findByText(p.nome)).toBeInTheDocument();
    await userEvent.click(screen.getByText('Valentina Oliveira Ferreira'));
    await userEvent.click(screen.getByRole('button', { name: 'Fazer Login' }));
    expect(await screen.findByText('Olá, Valentina!')).toBeInTheDocument();
    const lista = respostas['eu:4 /v1/eu/lembretes'] as ListaLembretes;
    const primeiro = lista.lembretes.find((l) => l.tipo === 'DOSE')!;
    const destaque = situacao(primeiro.pessoa.id).vacinaDestaqueHome!;
    expect(await screen.findByRole('heading', { level: 3, name: destaque.vacina.nome })).toBeInTheDocument();
  });

  it('entrando com e-mail, a carteira não oferece o PDF', async () => {
    renderizar('/entrar', null);
    await userEvent.click(await screen.findByRole('radio', { name: 'E-mail' }));
    await userEvent.click(screen.getByRole('button', { name: 'Fazer Login' }));
    await userEvent.click(await screen.findByRole('link', { name: 'Vacinação' }));
    expect(await screen.findByText(/Para baixar a carteira em PDF, entre com a sua conta gov.br/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Baixar carteira em PDF/ })).not.toBeInTheDocument();
  });
});

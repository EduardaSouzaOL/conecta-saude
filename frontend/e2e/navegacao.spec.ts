import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Mapa: os blocos do OpenStreetMap ficam fora do teste (rede); o resto é o app inteiro.
test.beforeEach(async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ status: 204 }));
});

async function semRolagemLateral(page: Page) {
  const larguras = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  expect(larguras[0]).toBeLessThanOrEqual(larguras[1]!);
}

async function acessivel(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).exclude('.leaflet-container').analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
}

test('fluxo completo navegando só por toques', async ({ page }) => {
  // Entrada simulada (protótipo "Entrar Como") → home do Conecta → módulo
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Bem-vindo(a)' })).toBeVisible();
  await acessivel(page);
  await page.getByText('Matheus Rocha Vasconcelos').click();
  await page.getByRole('button', { name: 'Fazer Login' }).click();
  await expect(page.getByText('Olá, Matheus!')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Acompanhe suas vacinações' })).toBeVisible();
  await expect(page.locator('.cartao-vacina')).toBeVisible();
  await acessivel(page);
  await page.getByRole('link', { name: 'Vacinação' }).click();
  await expect(page.getByText('Matheus Rocha Vasconcelos')).toBeVisible();
  // a demonstração simula o topo do Conecta
  await expect(page.getByRole('img', { name: 'Conecta Recife' })).toBeVisible();
  await semRolagemLateral(page);
  await acessivel(page);

  // Troca para a filha e abre as atrasadas pelo painel-resumo
  await page.getByRole('radio', { name: /Ana/ }).click();
  await expect(page.getByText('Ana Melo Vasconcelos')).toBeVisible();
  await page.getByRole('link', { name: /Atrasadas$/ }).click();
  await expect(page.getByRole('tab', { name: 'Atrasada' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText(/Estas regras ainda estão em alinhamento/).first()).toBeVisible();
  await semRolagemLateral(page);
  await acessivel(page);

  // Detalhe da vacina → mapa → unidade
  await page.locator('.cartao-vacina-topo').first().click();
  await expect(page.getByText('Protocolo')).toBeVisible();
  await acessivel(page);
  await page.getByRole('link', { name: 'Veja onde tomar essa vacina' }).click();
  await expect(page.getByRole('heading', { name: 'Postos próximos' })).toBeVisible();
  await expect(page.getByText(/Vacina é porta aberta/)).toBeVisible();
  await acessivel(page);
  await page.locator('.lista-unidades .unidade-nome a').first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Unidade de saúde' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Ver o caminho/ })).toHaveAttribute('href', /google\.com\/maps/);
  await acessivel(page);

  // Voltar duas vezes leva de novo ao detalhe da vacina
  await page.getByRole('button', { name: 'Voltar' }).click();
  await page.getByRole('button', { name: 'Voltar' }).click();
  await expect(page.getByText('Protocolo')).toBeVisible();

  // Barra inferior
  await page.getByRole('link', { name: 'Histórico' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Histórico de vacinas' })).toBeVisible();
  await acessivel(page);
  await page.getByRole('link', { name: 'Mapa' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Onde vacinar' })).toBeVisible();
  await page.getByRole('link', { name: 'Vacinas' }).click();
  await expect(page.getByRole('tablist')).toBeVisible();
  await page.getByRole('link', { name: 'Início' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Carteira de Vacinação Digital' })).toBeVisible();

  // Sino → lembretes
  await page.getByRole('link', { name: /Lembretes/ }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Lembretes' })).toBeVisible();
  await acessivel(page);
  await page.getByRole('link', { name: 'Ver a dose' }).first().click();
  await expect(page.getByText('Protocolo')).toBeVisible();

  // Carteira em PDF (login gov.br) e ouvidoria (aberta a todos)
  await page.getByRole('link', { name: 'Início' }).click();
  const baixando = page.waitForEvent('download');
  await page.getByRole('button', { name: /Baixar carteira em PDF/ }).click();
  expect((await baixando).suggestedFilename()).toMatch(/^carteira-vacinacao-\d+\.pdf$/);
  await page.getByRole('link', { name: 'Ouvidoria' }).click();
  await expect(page.getByRole('link', { name: /Ligar 136/ })).toBeVisible();
  await semRolagemLateral(page);
  await acessivel(page);
});

test('o cartão da vacina fica centralizado no carrossel do Início', async ({ page }) => {
  await page.goto('./#/entrar');
  await page.getByRole('button', { name: 'Fazer Login' }).click();
  await page.getByRole('link', { name: 'Vacinação' }).click();
  const cartao = page.locator('.carrossel .cartao-vacina').first();
  await expect(cartao).toBeVisible();
  const [esquerda, direita] = await cartao.evaluate((c) => {
    const cartao = c.getBoundingClientRect();
    const tela = c.closest('.conteudo')!.getBoundingClientRect();
    return [cartao.left - tela.left, tela.right - cartao.right];
  });
  expect(Math.abs(esquerda! - direita!)).toBeLessThanOrEqual(1);
});

test('o foco do teclado aparece em branco sobre o cartão azul da carteira', async ({ page }) => {
  await page.goto('./#/entrar');
  await page.getByRole('button', { name: 'Fazer Login' }).click();
  await page.getByRole('link', { name: 'Vacinação' }).click();
  const botao = page.getByRole('button', { name: /Baixar carteira em PDF/ });
  await botao.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(botao).toBeFocused();
  await expect(botao).toHaveCSS('outline-color', 'rgb(255, 255, 255)');
});

test('o mapa mostra todos os postos como pontos e o toque destaca o posto sem perder o zoom', async ({ page }) => {
  await page.goto('./#/entrar');
  await page.getByRole('button', { name: 'Fazer Login' }).click();
  await expect(page.getByText(/^Olá,/)).toBeVisible();
  await page.evaluate(() => { location.hash = '/mapa'; });
  const mapa = page.getByRole('region', { name: 'Mapa das unidades de saúde' });
  await expect(mapa.locator('.leaflet-marker-icon')).toHaveCount(131);
  await expect(mapa.locator('.pino-ponto').first()).toBeAttached();
  const antes = await mapa.locator('.pino-ponto').count();
  // seleciona pelo teclado: no zoom da cidade os pontos ficam muito juntos para um clique certeiro
  await mapa.locator('.leaflet-marker-icon').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Posto selecionado')).toBeVisible();
  await expect(mapa.locator('.pino-gota')).toHaveCount(1);
  await expect(mapa.locator('.pino-ponto')).toHaveCount(antes - 1);
});

test('usar a localização não recria o mapa', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: -8.0476, longitude: -34.877 });
  await page.goto('./#/entrar');
  await page.getByRole('button', { name: 'Fazer Login' }).click();
  await expect(page.getByText(/^Olá,/)).toBeVisible();
  await page.evaluate(() => { location.hash = '/mapa'; });
  const antes = await page.getByRole('region', { name: 'Mapa das unidades de saúde' }).elementHandle();
  await page.getByRole('button', { name: 'Usar minha localização' }).click();
  // a distância só aparece quando a lista com o ponto já chegou
  await expect(page.locator('.lista-unidades').getByText(/\d (m|km)\b/).first()).toBeVisible();
  expect(await antes!.evaluate((e) => e.isConnected)).toBe(true);
});

test('cada pessoa que entra vê a própria carteira', async ({ page }) => {
  for (const [nome, primeiro] of [['Valentina Oliveira Ferreira', 'Valentina'], ['Matheus Rocha Vasconcelos', 'Matheus']]) {
    await page.goto('./#/entrar');
    await page.getByText(nome).click();
    await page.getByRole('button', { name: 'Fazer Login' }).click();
    await expect(page.getByText(`Olá, ${primeiro}!`)).toBeVisible();
    await page.getByRole('link', { name: 'Vacinação' }).click();
    await expect(page.locator('.carteira-nome')).toHaveText(nome);
  }
  // a carteira de quem entrou antes não fica na tela
  await expect(page.getByRole('radio', { name: /Heitor/ })).toHaveCount(0);

  // entrando por e-mail, o PDF fica bloqueado (D22)
  await page.goto('./#/entrar');
  await page.locator('.chip-opcao', { hasText: 'E-mail' }).click();
  await expect(page.getByRole('radio', { name: 'E-mail' })).toBeChecked();
  await page.getByRole('button', { name: 'Fazer Login' }).click();
  await page.getByRole('link', { name: 'Vacinação' }).click();
  await expect(page.getByText(/Para baixar a carteira em PDF, entre com a sua conta gov.br/)).toBeVisible();
});

test('todas as telas: sem "não posso tomar", alvos de toque grandes', async ({ page }) => {
  await page.goto('./#/entrar');
  await page.getByRole('button', { name: 'Fazer Login' }).click();
  await expect(page.getByText(/^Olá,/)).toBeVisible();
  for (const rota of ['/conecta', '/', '/vacinas', '/vacinas?aba=proximas', '/historico', '/mapa', '/lembretes', '/atualizar-caderneta', '/ouvidoria', '/unidades/1']) {
    await page.evaluate((r) => { location.hash = r; }, rota);
    await expect(page.locator('.spinner')).toHaveCount(0);
    const texto = (await page.locator('body').innerText()).toLowerCase();
    expect(texto, rota).not.toContain('não posso tomar');
    await semRolagemLateral(page);
    const pequenos = await page.evaluate(() =>
      [...document.querySelectorAll('.barra-inferior a, button, .botao, .chip')]
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.width > 0 && (r.height < 44 || r.width < 44)).length,
    );
    expect(pequenos, `alvos menores que 44px em ${rota}`).toBe(0);
  }
});

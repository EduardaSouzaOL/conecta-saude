// Screenshots de todas as telas + screencast navegando, em tela de celular (iPhone 13),
// contra o build de demonstração (dados sintéticos, RNF08).
// Uso: `npm run build:demo`, depois `npx vite preview --mode demo --port 4173` e `npm run capturar:telas`.
// O vídeo sai no tamanho da tela (o Chromium grava em 1x); ampliar com ffmpeg se precisar.
// Saída: SAIDA (padrão frontend/capturas, fora do git) com png/*.png e screencast.webm.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, devices } from 'playwright';

const BASE = process.env.BASE ?? 'http://localhost:4173/';
const SAIDA = resolve(process.env.SAIDA ?? new URL('../capturas', import.meta.url).pathname);
const PNG = resolve(SAIDA, 'png');
mkdirSync(PNG, { recursive: true });

const aparelho = devices['iPhone 13'];
const { width, height } = aparelho.viewport;
const navegador = await chromium.launch();

async function pronto(page) {
  // Sem spinner na tela, resolve na hora; spinner que não some em 10 s é erro.
  await page.locator('.spinner').waitFor({ state: 'detached', timeout: 10_000 });
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(600);
}

// ---------- 1) Screenshots ----------
let n = 0;
async function foto(page, nome) {
  await pronto(page);
  n += 1;
  const arquivo = `${String(n).padStart(2, '0')}-${nome}`;
  await page.screenshot({ path: resolve(PNG, `${arquivo}.png`) });
  await page.screenshot({ path: resolve(PNG, `${arquivo}-inteira.png`), fullPage: true });
  console.log('tela', arquivo);
}
const irPara = (page, rota) => page.evaluate((r) => { location.hash = r; }, rota);

{
  const ctx = await navegador.newContext(aparelho);
  const page = await ctx.newPage();
  await page.goto(BASE + '#/entrar');
  await foto(page, 'entrar');
  await page.getByText('Matheus Rocha Vasconcelos').click();
  await page.getByRole('button', { name: 'Fazer Login' }).click();
  await foto(page, 'home-conecta');
  await page.getByRole('link', { name: 'Vacinação' }).click();
  await foto(page, 'inicio');
  for (const aba of ['atrasadas', 'ja-pode-tomar', 'em-dia', 'proximas']) {
    await irPara(page, `/vacinas?aba=${aba}`);
    await foto(page, `vacinas-${aba}`);
  }
  // Dependente com atrasadas → detalhe da vacina
  await irPara(page, '/');
  await pronto(page);
  await page.getByRole('radio', { name: /Ana/ }).click();
  await page.getByRole('link', { name: /Atrasadas$/ }).click();
  await foto(page, 'vacinas-atrasadas-dependente');
  await page.locator('.cartao-vacina-topo').first().click();
  await foto(page, 'detalhe-vacina');
  await page.getByRole('link', { name: 'Veja onde tomar essa vacina' }).click();
  await foto(page, 'onde-tomar');
  await page.locator('.lista-unidades .unidade-nome a').first().click();
  await foto(page, 'unidade');
  for (const rota of ['historico', 'mapa', 'lembretes', 'atualizar-caderneta', 'ouvidoria']) {
    await irPara(page, `/${rota}`);
    await foto(page, rota);
  }
  // Mapa com posto selecionado
  await irPara(page, '/mapa');
  await pronto(page);
  await page.locator('.leaflet-marker-icon').first().focus();
  await page.keyboard.press('Enter');
  await foto(page, 'mapa-posto-selecionado');
  await ctx.close();
}
{
  // Entrada por e-mail: PDF bloqueado (D22)
  const ctx = await navegador.newContext(aparelho);
  const page = await ctx.newPage();
  await page.goto(BASE + '#/entrar');
  await pronto(page);
  await page.locator('.chip-opcao', { hasText: 'E-mail' }).click();
  await page.getByRole('button', { name: 'Fazer Login' }).click();
  await pronto(page);
  await page.getByRole('link', { name: 'Vacinação' }).click();
  await foto(page, 'inicio-login-email');
  await ctx.close();
}

// ---------- 2) Screencast ----------
{
  const ctx = await navegador.newContext({
    ...aparelho,
    recordVideo: { dir: SAIDA, size: { width, height } },
  });
  const page = await ctx.newPage();
  const pausa = (ms = 1500) => page.waitForTimeout(ms);
  const rolar = async () => {
    for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 350); await pausa(700); }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await pausa(800);
  };
  const clicar = async (loc) => { await loc.scrollIntoViewIfNeeded(); await pausa(500); await loc.click(); await pronto(page); await pausa(); };

  await page.goto(BASE + '#/entrar');
  await pronto(page);
  await pausa(2000);
  await clicar(page.getByText('Matheus Rocha Vasconcelos'));
  await clicar(page.getByRole('button', { name: 'Fazer Login' }));
  await rolar();
  await clicar(page.getByRole('link', { name: 'Vacinação' }));
  await rolar();
  await clicar(page.getByRole('radio', { name: /Ana/ }));
  await clicar(page.getByRole('link', { name: /Atrasadas$/ }));
  for (const aba of ['Já posso tomar', 'Em dia', 'Próximas', 'Atrasada']) {
    await clicar(page.getByRole('tab', { name: aba }));
  }
  await clicar(page.locator('.cartao-vacina-topo').first());
  await rolar();
  await clicar(page.getByRole('link', { name: 'Veja onde tomar essa vacina' }));
  await rolar();
  await clicar(page.locator('.lista-unidades .unidade-nome a').first());
  await clicar(page.getByRole('button', { name: 'Voltar' }));
  await clicar(page.getByRole('button', { name: 'Voltar' }));
  await clicar(page.getByRole('link', { name: 'Histórico' }));
  await rolar();
  await clicar(page.getByRole('link', { name: 'Mapa' }));
  await page.locator('.leaflet-marker-icon').first().focus();
  await page.keyboard.press('Enter');
  await pausa(2000);
  await clicar(page.getByRole('link', { name: 'Vacinas' }));
  await clicar(page.getByRole('link', { name: 'Início' }));
  await clicar(page.getByRole('link', { name: /Lembretes/ }).first());
  await clicar(page.getByRole('link', { name: 'Início' }));
  await clicar(page.getByRole('link', { name: 'Ouvidoria' }));
  await rolar();
  await pausa(1500);
  const video = page.video();
  await ctx.close();
  const destino = resolve(SAIDA, 'screencast.webm');
  await video.saveAs(destino);
  await video.delete();
  console.log('video', destino);
}
await navegador.close();

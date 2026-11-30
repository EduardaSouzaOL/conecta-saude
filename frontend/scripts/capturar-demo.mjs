// Captura respostas da API (perfil dev, base sintética) para o modo demonstração.
// Uso: com o backend rodando em http://localhost:8080 (perfil dev), `npm run gerar:demo`.
// Só dados sintéticos (RNF08). Gera src/demo/dados.json.
import { writeFileSync } from 'node:fs';

const API = process.env.API ?? 'http://localhost:8080';

async function pedir(caminho, token) {
  const r = await fetch(API + caminho, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!r.ok) throw new Error(`${caminho}: ${r.status}`);
  return r;
}
const get = async (caminho, token) => (await pedir(caminho, token)).json();

const respostas = {};
/** PDFs entram na demonstração em base64. */
const guardarPdf = async (caminho, token) => {
  respostas[caminho] = Buffer.from(await (await pedir(caminho, token)).arrayBuffer()).toString('base64');
};
// Quem pode "entrar" na demonstração é a API que diz (minha-vacinacao.demo.pessoas).
const demo = await get('/v1/demo/pessoas');
respostas['/v1/demo/pessoas'] = demo;
for (const { id, tokenGovBr, tokenEmail } of demo.pessoas) {
  const eu = await get('/v1/eu', tokenGovBr);
  respostas[`eu:${id} /v1/eu`] = eu;
  respostas[`eu:${id}-email /v1/eu`] = await get('/v1/eu', tokenEmail);
  respostas[`eu:${id} /v1/eu/lembretes`] = await get('/v1/eu/lembretes', tokenGovBr);
  for (const p of [eu.pessoa, ...eu.dependentes.map((d) => d.pessoa)]) {
    const base = `/v1/pessoas/${p.id}`;
    const campanhas = `/v1/campanhas?idPessoa=${p.id}&vigentes=true`;
    const sv = await get(`${base}/situacao-vacinal`, tokenGovBr);
    respostas[`${base}/situacao-vacinal`] = sv;
    for (const caminho of [`${base}/registros`, campanhas]) respostas[caminho] = await get(caminho, tokenGovBr);
    for (const v of sv.vacinas) {
      respostas[`${base}/vacinas/${v.vacina.id}`] = await get(`${base}/vacinas/${v.vacina.id}`, tokenGovBr);
      if (v.temComprovante) await guardarPdf(`${base}/vacinas/${v.vacina.id}/comprovante.pdf`, tokenGovBr);
    }
    await guardarPdf(`${base}/carteira.pdf`, tokenGovBr);
  }
}
const um = demo.pessoas[0].tokenGovBr;
respostas['/v1/ouvidoria'] = await get('/v1/ouvidoria', um);
const unidades = await get('/v1/unidades', um);
respostas['/v1/unidades'] = unidades;
for (const u of unidades.unidades) {
  respostas[`/v1/unidades/${u.id}`] = await get(`/v1/unidades/${u.id}`, um);
}

writeFileSync(new URL('../src/demo/dados.json', import.meta.url), JSON.stringify({ geradoEm: new Date().toISOString(), respostas }));
console.log(`${Object.keys(respostas).length} respostas capturadas de ${demo.pessoas.length} famílias.`);

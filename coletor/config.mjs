// Configuração, logo e segredos moram numa pasta do usuário, fora do repositório. PAINEL_DADOS troca essa pasta.
import {existsSync, readFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export const PASTA = resolve(process.env.PAINEL_DADOS || join(homedir(),'.painel-do-tablet'));
const CONTAINER = /^\w[\w.-]*$/; // vai dentro do comando remoto: nada além de nome

export function confere(c) {
  const exige = (ok, m) => { if (!ok) throw new Error(m); }, texto = t => typeof t === 'string' && t.trim();
  exige(c && typeof c === 'object' && !Array.isArray(c), 'o arquivo precisa ser um objeto { }');
  const {nome = 'Painel do tablet', porta = 4817, projetos = [], ssh = null} = c, nomes = new Set();
  exige(texto(nome) && nome.length <= 40, '"nome" precisa ser um texto de até 40 letras');
  exige(Number.isInteger(porta) && porta >= 1024 && porta < 65535, '"porta" precisa ser um número entre 1024 e 65534');
  exige(Array.isArray(projetos), '"projetos" precisa ser uma lista [ ]');
  for (const p of projetos) {
    exige(texto(p?.nome) && !nomes.has(p.nome), 'todo projeto precisa de um "nome", sem repetir'); nomes.add(p.nome);
    exige(p.prod || p.hml, `"${p.nome}" precisa de "prod" ou "hml"`);
    for (const a of [p.prod, p.hml].filter(Boolean)) {
      exige(URL.canParse(a.url) && a.url.startsWith('https://'), `"${p.nome}": "url" precisa começar com https://`);
      exige(a.container === undefined || CONTAINER.test(a.container), `"${p.nome}": "container" não é um nome válido`);
    }
  }
  if (ssh) {
    exige(/^\w[\w.@-]*$/.test(ssh.destino ?? ''), '"ssh.destino" precisa ser usuario@servidor ou um apelido do ~/.ssh/config');
    exige(Array.isArray(ssh.backups ?? []) && (ssh.backups ?? []).every(b => texto(b?.nome) && CONTAINER.test(b.container ?? '')), 'cada item de "ssh.backups" precisa de "nome" e "container"');
  }
  return {nome, porta, projetos, ssh: ssh && {destino:ssh.destino, backups:ssh.backups ?? []}};
}

const arquivo = join(PASTA,'config.json');
export const CONFIG = (() => {
  try { return confere(existsSync(arquivo) ? JSON.parse(readFileSync(arquivo,'utf8').replace(/^\uFEFF/,'')) : {}); }
  catch (e) { console.error(`Configuração com erro em ${arquivo}\n  ${e.message}`); process.exit(2); } // 2: ligar.cmd mostra e espera
})();
const minha = join(PASTA,'logo.png');
export const LOGO = existsSync(minha) ? minha : fileURLToPath(new URL('../painel/logo.png',import.meta.url));

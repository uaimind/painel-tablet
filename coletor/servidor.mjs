// Coletor e servidor do painel do tablet. Só leitura, só neste PC: node coletor/servidor.mjs [--abrir]
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {readFileSync, writeFileSync, mkdirSync, existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createInterface} from 'node:readline';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {CONFIG, LOGO, PASTA} from './config.mjs';
import {segredos, igual, meuIp, codigos} from './rede.mjs';
import {leitura, quemEspera, agentes, conversa, pesa, janela, site, semInternet, servidor, limpa} from './regras.mjs';

// No tablet a porta é sempre a 4817, fixa no app; o adb liga essa ponta à porta escolhida no PC.
const PORTA = CONFIG.porta, PORTA_REDE = PORTA+1, PORTA_TABLET = 4817, SEG = 1e3, MIN = 60e3;
const aqui = p => fileURLToPath(new URL(p, import.meta.url));
const ORCA_PADRAO = process.env.LOCALAPPDATA+'/Programs/orca/resources/bin/orca.exe', ORCA = existsSync(ORCA_PADRAO) ? ORCA_PADRAO : 'orca';
const PROJETOS = CONFIG.projetos, SSH = PROJETOS.length ? CONFIG.ssh : null;
mkdirSync(PASTA,{recursive:true});

// ---- fontes: cada uma no seu ritmo; a falha de uma não toca nas outras ----
const fontes = {};
function guarda(nome, dado, lida = Date.now()) { Object.assign(fontes[nome] ??= {}, {dado, lida}); }
const espera = ms => new Promise(r => setTimeout(r, ms));
async function repete(nome, cada, validade, ler, recuo = [cada]) {
  fontes[nome] = {validade}; let falhas = 0;
  for (;;) {
    try { const r = await ler(); if (r !== undefined) guarda(nome, r); if (falhas) console.log(hora(), nome+': voltou'); falhas = 0; }
    catch (e) { if (!falhas++) console.log(hora(), nome+': sem leitura ('+(/^[\w-]{1,30}$/.test(e.message) ? e.message : e.code || 'erro')+')'); } // nunca a saída bruta
    await espera(falhas ? recuo[Math.min(falhas,recuo.length)-1] : cada);
  }
}
const hora = () => new Date().toLocaleTimeString('pt-BR');

function roda(cmd, args, {limite = 15*SEG, linhas, acha, env, shell} = {}) {
  return new Promise((ok, nao) => {
    const p = spawn(cmd, args, {windowsHide:true, env, shell, stdio:[linhas ? 'pipe' : 'ignore','pipe','ignore']});
    let s = '', fim = false;
    const acaba = (f, v) => { if (fim) return; fim = true; clearTimeout(t); f(v); };
    const t = setTimeout(() => { shell ? spawn('taskkill',['/pid',String(p.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'}) : p.kill(); acaba(nao, new Error('demorou')); }, limite);
    p.on('error', e => acaba(nao, e));
    p.stdout.setEncoding('utf8');
    if (acha) createInterface({input:p.stdout}).on('line', l => { let v; try { v = acha(JSON.parse(l)); } catch {} if (v) { p.stdin.end(); acaba(ok, v); } });
    else p.stdout.on('data', d => s += d);
    p.on('close', c => acha ? acaba(nao, new Error('sem-resposta')) : c ? acaba(nao, new Error('saida-'+c)) : acaba(ok, s));
    if (linhas) { p.stdin.on('error', () => {}); for (const l of linhas) p.stdin.write(JSON.stringify(l)+'\n'); }
  });
}
const orca = async (...a) => { const r = JSON.parse(await roda(ORCA, [...a,'--json'])); if (!r.ok) throw new Error('orca-recusou'); return r.result; };

repete('agentes', 5*SEG, 25*SEG, async () => agentes((await orca('worktree','ps')).worktrees, Date.now(), conversas));

let bots = [], botsEm = 0, conversas = {};
repete('itens', 10*SEG, 45*SEG, async () => {
  if (Date.now()-botsEm > MIN) {
    bots = (await orca('bot','list')).bots.map(b => b.name); botsEm = Date.now();
    for (const b of bots) try { for (const c of (await orca('bot','chats','--bot',b)).chats) conversas[c.id] = conversa(c) ?? conversas[c.id]; } catch {} // sem título, fica o nome do bot
  }
  const itens = [];
  for (const b of bots) itens.push(...(await orca('bot','item','list','--bot',b,'--status','needs-you','--limit','100')).items);
  for (const i of itens) if (i.question) try { i.eventos = (await orca('bot','item','show','--id',String(i.number))).events; } catch {} // sem isto, todas contam como abertas
  return itens;
});

// Assinaturas: primeiro o que o Orca já tem; se faltar ou envelhecer, pergunta à própria CLI, no máximo a cada 5 min.
const LIMITE = {validade:12*MIN}; fontes.claude = {...LIMITE}; fontes.codex = {...LIMITE};
const jan = (usado, reset, min) => ({usado, reset, dur:min*MIN});
const DIRETO = {
  codex: () => roda('codex app-server', [], {shell:true, linhas:[
    {id:1,method:'initialize',params:{clientInfo:{name:'painel',version:'1'}}}, {method:'initialized'}, {id:2,method:'account/rateLimits/read'}],
    acha: m => { const r = m.id === 2 && m.result?.rateLimits; return r && {curta:r.primary && jan(r.primary.usedPercent,r.primary.resetsAt*1e3,r.primary.windowDurationMins), semana:r.secondary && jan(r.secondary.usedPercent,r.secondary.resetsAt*1e3,r.secondary.windowDurationMins)}; }}),
  claude: () => roda('claude -p --input-format stream-json --output-format stream-json --verbose --setting-sources "" --no-session-persistence --strict-mcp-config', [], {shell:true, limite:25*SEG,
    env:Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^CLAUDE/i.test(k) || k === 'CLAUDE_CONFIG_DIR')),
    linhas:[{type:'control_request',request_id:'u',request:{subtype:'get_usage'}}],
    acha: m => { const r = m.response?.response?.rate_limits, j = (x,min) => x && jan(x.utilization,Date.parse(x.resets_at),min); return r && {curta:j(r.five_hour,300), semana:j(r.seven_day,10080)}; }})
};
const diretoEm = {};
repete('assinaturas', 2*MIN, 5*MIN, async () => {
  let r = {}; try { r = (await orca('account','list')).rateLimits ?? {}; } catch {}
  await Promise.all(['claude','codex'].map(async n => {
    const x = r[n], j = w => w && jan(w.usedPercent,w.resetsAt,w.windowMinutes);
    if (x?.status === 'ok' && Date.now()-x.updatedAt < 10*MIN) return guarda(n, {curta:j(x.session), semana:j(x.weekly)}, x.updatedAt);
    if (Date.now()-(diretoEm[n] ?? 0) < 5*MIN) return;
    diretoEm[n] = Date.now(); try { guarda(n, await DIRETO[n]()); } catch { console.log(hora(), n+': sem leitura direta'); }
  }));
  return true;
});

repete('agenda', 5*MIN, 16*MIN, async () => {
  const ate = new Date(Date.now()+7*24*60*MIN).toLocaleDateString('sv-SE');
  return (await orca('calendar','list','--from',new Date().toLocaleDateString('sv-SE'),'--to',ate)).events
    .filter(e => !e.allDay && e.status !== 'cancelled').map(e => ({nome:limpa(e.title,60) || 'Compromisso sem nome', em:Date.parse(e.start), fim:Date.parse(e.end)})).sort((a,b) => a.em-b.em);
}, [30*SEG]);

// PC: CPU e memória pelo Node; vídeo e programa que pesa por um PowerShell que fica aberto
fontes.maquina = {validade:35*SEG};
let cpuAntes = os.cpus();
const cpu = () => { const a = os.cpus(), soma = cs => cs.reduce((t,c) => { const x = Object.values(c.times).reduce((p,q)=>p+q); return [t[0]+c.times.idle, t[1]+x]; },[0,0]), [i0,t0] = soma(cpuAntes), [i1,t1] = soma(a); cpuAntes = a; return Math.round(100-(i1-i0)*100/Math.max(1,t1-t0)); };
const APELIDO = {chrome:'Chrome', msedge:'Edge', node:'Node.js', Code:'VS Code', vmmem:'WSL', vmmemWSL:'WSL', dwm:'Windows', 'Memory Compression':'Windows'};
const apelido = n => limpa(APELIDO[n] ?? String(n ?? '').replace(/^./,c => c.toUpperCase()),24);
(async () => { for (;;) {
  const p = spawn('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',aqui('pc.ps1'),'-Pai',String(process.pid)],{windowsHide:true,stdio:['ignore','pipe','ignore']});
  createInterface({input:p.stdout}).on('line', l => { try {
    const d = JSON.parse(l), m = {cpu:cpu(), mem:Math.round(100-os.freemem()*100/os.totalmem()), video:d.video === null ? null : Math.round(d.video)};
    const pior = (m.video ?? 0) > Math.max(m.cpu,m.mem) ? 'video' : m.mem >= 85 && m.mem > m.cpu ? 'mem' : 'cpu', num = n => n.toFixed(n < 10 ? 1 : 0).replace('.',',');
    const [nome,uso] = pior === 'video' ? d.placa : d[pior];
    guarda('maquina', {...m, pior, culpado:pesa(pior,uso) ? apelido(nome) : null, uso: pior === 'mem' ? num(uso)+' GB' : num(uso)+'% '+(pior === 'cpu' ? 'da CPU' : 'do vídeo')});
  } catch {} });
  await new Promise(r => { p.on('close',r); p.on('error',r); }); await espera(30*SEG);
} })();

// Sites: um GET por endereço por minuto. O certificado sai da mesma conexão, sem consulta extra.
const MEMORIA = join(PASTA,'sites.json');
let sites = existsSync(MEMORIA) ? JSON.parse(readFileSync(MEMORIA,'utf8')) : {}, salvo = '';
const pega = url => new Promise(ok => {
  const t0 = Date.now(), r = https.get(url,{agent:false, signal:AbortSignal.timeout(10*SEG), headers:{'user-agent':'painel-saude'}}, res => {
    const vence = Date.parse(res.socket.getPeerCertificate?.()?.valid_to); res.on('error',() => {}); res.destroy(); ok({status:res.statusCode, ms:Date.now()-t0, vence}); });
  r.on('error', () => ok({erro:true}));
});
const alvos = PROJETOS.flatMap(p => ['prod','hml'].filter(a => p[a]).map(a => ({chave:p.nome+'/'+a, nome:p.nome, url:p[a].url})));
if (PROJETOS.length) repete('sites', MIN, 3*MIN, async () => {
  const rs = await Promise.all(alvos.map(a => pega(a.url)));
  if (await semInternet(rs, () => pega('https://1.1.1.1/'))) throw new Error('sem-internet'); // o problema é aqui, não nos sites
  const agora = Date.now();
  sites = Object.fromEntries(alvos.map((a,i) => [a.chave, {...site(sites[a.chave], rs[i], agora), vence:rs[i].vence || sites[a.chave]?.vence}]));
  const memoria = JSON.stringify(sites, (k,v) => k === 'ms' ? undefined : v);
  if (memoria !== salvo) { writeFileSync(MEMORIA, memoria); salvo = memoria; }
  return sites;
});

// Servidor por SSH, só se configurado: uma conexão, este comando fixo e nada além de leitura.
const CONSULTA = `echo @cpu; vmstat 1 2 | tail -1
echo @mem; free -m | sed -n 2p
echo @disco; df -hP / | tail -1
echo @docker; docker ps -a --format '{{.Names}}|{{.State}}|{{.Status}}|{{.CreatedAt}}'
${(SSH?.backups ?? []).map((b,i) => `echo @b${i}; docker logs --timestamps --since 50h ${b.container} 2>&1 | grep -aE '\\[backup\\]|job (succeeded|failed)' | cut -c1-240 | tail -500
`).join('')}true`;
if (SSH) repete('servidor', 5*MIN, 7*MIN, async () => { while (!fontes.sites.dado) await espera(5*SEG); // no logon a rede pode chegar depois
  return servidor(await roda('ssh',['-n','-T','-o','BatchMode=yes','-o','ConnectTimeout=8','-o','StrictHostKeyChecking=yes','-o','ServerAliveInterval=5',SSH.destino,CONSULTA],{limite:25*SEG}), Date.now(), SSH.backups); },
  [10*MIN, 20*MIN, 30*MIN]);

// ---- o que o tablet recebe ----
function estado() {
  const agora = Date.now(), l = n => leitura(fontes[n], agora), F = Object.fromEntries(['agentes','itens','claude','codex','agenda','maquina','sites','servidor'].map(n => [n,l(n)]));
  const sub = f => f.ok ? {lida:f.lida, ok:true, dado:Object.fromEntries(['curta','semana'].map(k => { const j = f.dado[k]; return [k, j ? janela(j.usado,j.reset,j.dur,f.lida,agora) : null]; }))} : f;
  const srv = F.servidor.dado, deploy = c => c && srv?.deploy[c] || null;
  const certs = {}; if (F.sites.ok) for (const a of alvos) { const d = Math.floor((F.sites.dado[a.chave].vence-agora)/(24*60*MIN)); if (d < 21) certs[a.nome] = Math.min(d, certs[a.nome] ?? 99); }
  const amb = (p,a) => { if (!p[a]) return null; const {estado,desde,ms} = F.sites.dado[p.nome+'/'+a]; return {estado,desde,ms,deploy:deploy(p[a].container)}; };
  return {versao:VERSAO, agora,
    espera:{ok:F.agentes.ok && F.itens.ok, lida:Math.min(F.agentes.lida ?? 0, F.itens.lida ?? 0) || null, dado:quemEspera(F.itens.dado, F.agentes.dado, agora)},
    agentes:{...F.agentes, dado:F.agentes.dado?.map(({conversa,...a}) => a) ?? null}, claude:sub(F.claude), codex:sub(F.codex),
    agenda:{...F.agenda, dado:F.agenda.ok ? F.agenda.dado.find(e => e.fim > agora) ?? {} : null}, maquina:F.maquina,
    sites:PROJETOS.length ? {...F.sites, dado:F.sites.ok ? {projetos:PROJETOS.map(p => ({nome:p.nome, prod:amb(p,'prod'), hml:amb(p,'hml')})), certs:Object.entries(certs)} : null} : null, // null: não configurado, a tela esconde
    servidor:SSH ? {...F.servidor, dado:srv && (({deploy,...r}) => r)(srv)} : null};
}

const TIPO = {html:'text/html', css:'text/css', js:'text/javascript'};
const ARQ = Object.fromEntries([['/','index.html'],['/painel.css','painel.css'],['/painel.js','painel.js']].map(([r,f]) => [r,{corpo:readFileSync(aqui('../painel/'+f)), tipo:TIPO[f.split('.')[1]]+'; charset=utf-8'}]));
ARQ['/logo.png'] = {corpo:readFileSync(LOGO), tipo:'image/png'};
ARQ['/'].corpo = Buffer.from(ARQ['/'].corpo.toString('utf8').replace('<title>Painel do tablet',() => '<title>'+CONFIG.nome.replace(/&/g,'&amp;').replace(/</g,'&lt;')));
const VERSAO = createHash('sha256').update(Object.values(ARQ).map(a => a.corpo.toString('latin1')).join()).digest('hex').slice(0,12);
const REDE = (() => { try { return segredos(); } catch (e) { console.log('Wi-Fi desligado: não foi possível criar o certificado'); return null; } })();
const parear = codigos();
let ipRede = null;
// hosts: a quem o pedido precisa se dirigir; chave: exigida em tudo que vem pela rede
const atende = (hosts, chave) => (q, r) => {
  const manda = (c, tipo, corpo) => { r.writeHead(c,{'content-type':tipo, 'cache-control':'no-store', 'x-content-type-options':'nosniff', 'referrer-policy':'no-referrer', 'cross-origin-resource-policy':'same-origin',
    ...(chave ? {} : {connection:'close'}), // no cabo, conexão velha não pode sobreviver ao cabo
    'content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}); r.end(corpo); };
  if (!hosts().includes(q.headers.host)) return manda(403,'text/plain','');
  if (chave && !igual(q.headers.authorization,'Bearer '+chave)) return manda(401,'text/plain','');
  if (q.method !== 'GET') return manda(405,'text/plain','');
  if (q.url === '/estado') return manda(200,'application/json',JSON.stringify(estado()));
  if (q.url === '/parear' && !chave && REDE && parear.usa(q.headers['x-codigo'])) return manda(200,'application/json',JSON.stringify({chave:REDE.chave, ip:ipRede, porta:PORTA_REDE}));
  const a = Object.hasOwn(ARQ,q.url) && ARQ[q.url]; a ? manda(200,a.tipo,a.corpo) : manda(404,'text/plain','');
};
const srv = http.createServer(atende(() => [`127.0.0.1:${PORTA}`,`localhost:${PORTA}`,`127.0.0.1:${PORTA_TABLET}`]));
srv.on('error', e => { console.log(e.code === 'EADDRINUSE' ? `A porta ${PORTA} já está em uso: o painel provavelmente já está ligado.` : 'Servidor não abriu: '+e.code); process.exit(e.code === 'EADDRINUSE' ? 3 : 1); }); // 3: ligar.cmd não religa
srv.listen(PORTA,'127.0.0.1',() => { console.log(hora(),`Painel em http://127.0.0.1:${PORTA}/`); if (REDE) rede(); });

// Wi-Fi de casa: HTTPS só no IP da rede local, refeito se o IP mudar
async function rede() { let s = null;
  for (;;) {
    const ip = await meuIp();
    if (ip !== ipRede || (ip && !s?.listening)) {
      s?.close(); s?.closeAllConnections(); s = null; ipRede = ip;
      if (ip) { s = https.createServer({pfx:REDE.pfx, passphrase:REDE.passphrase, minVersion:'TLSv1.2', keepAliveTimeout:15*SEG}, atende(() => [`${ip}:${PORTA_REDE}`], REDE.chave));
        s.maxConnections = 32; s.on('error', e => console.log(hora(),'Wi-Fi: '+e.code)); s.on('tlsClientError', () => {}); s.listen(PORTA_REDE,ip); }
      console.log(hora(), ip ? 'Wi-Fi: atendendo na rede local' : 'Wi-Fi: sem rede local');
    }
    await espera(30*SEG);
  }
}

// Cabo: o adb avisa quando o tablet aparece, e o caminho é refeito sozinho.
const APP = 'painel.tablet';
let abrir = process.argv.includes('--abrir'), ligado = '', denovo;
async function tablet() {
  const ids = [...(await roda('adb',['devices'])).matchAll(/^(\S+)\s+device\s*$/gm)].map(m => m[1]); let s = '';
  for (const id of ids) if (!s && await roda('adb',['-s',id,'shell','pm','path',APP]).catch(() => '')) s = id; // só mexe em aparelho que tem o app
  clearTimeout(denovo); if (!s && ids.length) denovo = setTimeout(tenta, 30*SEG); // o app pode ser instalado com o painel ligado
  if (s === ligado) return; ligado = s; if (!s) return console.log(hora(),'tablet: fora do cabo');
  await roda('adb',['-s',s,'reverse',`tcp:${PORTA_TABLET}`,`tcp:${PORTA}`]); console.log(hora(),'tablet: ligado pelo cabo');
  // O cabo renova o pareamento. O destino só aceita mensagem do adb, e a chave não passa pela linha de comando.
  if (REDE) await roda('adb',['-s',s,'shell','am','broadcast','-n',APP+'/.Parear','--es','codigo',parear.novo(),'--es','pino',REDE.pino]).catch(() => {});
  if (abrir) { abrir = false; await roda('adb',['-s',s,'shell','am','start','-n',APP+'/.Painel']); }
}
const tenta = () => tablet().catch(() => { ligado = ''; console.log(hora(),'tablet: o caminho pelo cabo não abriu'); setTimeout(tenta,15*SEG); });
(async () => { for (;;) {
  const p = spawn('adb',['track-devices'],{windowsHide:true,stdio:['ignore','pipe','ignore']});
  p.stdout.on('data', () => setTimeout(tenta,500));
  await new Promise(r => { p.on('close',r); p.on('error',r); }); ligado = ''; await espera(15*SEG);
} })();

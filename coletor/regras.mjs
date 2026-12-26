// Regras do painel, sem entrada nem saída, para poderem ser testadas.
const MIN = 60e3, H = 60*MIN;

// Texto vindo de agente ou agenda: tira marcação e corta em palavra inteira.
export function limpa(t, n = 500) {
  t = String(t ?? '').replace(/!?\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/\*\*|__|`+|^\s*#+\s*/gm,'').replace(/\s+/g,' ').trim();
  if (t.length <= n) return t;
  const c = t.slice(0,n-1); return c.slice(0, c.lastIndexOf(' ') > n*.6 ? c.lastIndexOf(' ') : undefined).replace(/[\s,.;:]+$/,'')+'…';
}

const linhas = t => String(t ?? '').split('\n').map(l => limpa(l)).join('\n').replace(/\n{3,}/g,'\n\n').trim().slice(0,6000);

// Dado só vale dentro do prazo. Vencido, some: fica apenas a hora da última leitura.
export function leitura(f, agora) {
  const ok = !!f && f.dado !== undefined && agora - f.lida <= f.validade;
  return {ok, lida: f?.lida ?? null, dado: ok ? f.dado : null};
}

const pergunta = t => limpa(t,2000).match(/[^.!?…]*\?/g)?.pop().trim();

// Perguntas do item ainda sem resposta. A resposta aponta para o evento da pergunta: por posição ou em linhas "pergunta → resposta".
export function abertas(q, eventos = []) {
  const ds = q?.decisions ?? [], feitas = new Set();
  for (const {actor,data} of eventos) if (actor?.kind === 'owner' && data?.answers === q?.eventId) {
    const ls = String(data.text ?? '').split('\n').map(l => l.trim());
    const quais = Array.isArray(data.decisions) ? ds.map((_,i) => data.decisions[i] && typeof data.decisions[i] === 'object') : ds.map(d => ls.some(l => l.startsWith(d.question+' →') || l.startsWith(limpa(d.question)+' →')));
    if (!quais.some(Boolean)) quais[ds.findIndex((_,i) => !feitas.has(i))] = true; // texto solto responde a primeira aberta, como no Orca
    quais.forEach((sim,i) => sim && feitas.add(i));
  }
  const l = ds.filter((_,i) => !feitas.has(i));
  return l.length ? l : ds; // item ainda em "Needs you": na dúvida, mostra
}

// Título de conversa de bot. Se for só link ou arquivo, vale o último pedido do dono; mensagem automática não serve.
const semLink = t => limpa(String(t ?? '').replace(/@"[^"]*("|$)|\[file:[^\]]*(\]|$)|https?:\/\/\S+/g,' '),52);
export const conversa = c => c.home ? '' : [semLink(c.title), /^─/.test(c.lastAsked ?? '') ? '' : semLink(c.lastAsked)].find(t => /\p{L}/u.test(t)); // '' é a principal; undefined, sem título útil

// Programa só aparece quando pesa: 10% da CPU ou do vídeo, ou memória do PC quase cheia.
export const pesa = (recurso, uso) => recurso === 'mem' || uso >= 10;

// Quem espera o dono: itens em "Needs you" e agentes parados com pergunta. "Waiting" espera terceiros e não entra.
export function quemEspera(itens, agentes, agora) {
  const conversas = new Set(), lista = [];
  for (const i of itens ?? []) {
    if (i.status !== 'needs_you' || i.snoozedUntil > agora) continue;
    conversas.add(i.chat?.id);
    const q = i.question, texto = q?.text ?? '', ds = abertas(q, i.eventos), corte = ds.length ? texto.indexOf(q.decisions[0].question) : -1;
    const contexto = corte < 0 ? (ds.length && q.gist) || texto || i.description || i.title : texto.slice(0,corte).replace(/\s*1\.\s*$/,'');
    lista.push({id:'item'+i.number, onde:limpa(i.owner?.name,40), tarefa:limpa(i.title,60), pergunta:limpa(ds[0]?.question || pergunta(texto) || texto || i.title,110),
      n:ds.length || 1, desde:i.eventos?.find(e => e.id === q?.eventId)?.at ?? i.updatedAt, msg:linhas(contexto),
      perguntas:ds.map(d => ({texto:limpa(d.question), opcoes:(d.replies ?? []).map(r => ({texto:limpa(r.label), detalhe:limpa(r.detail), boa:!!r.recommended}))}))});
  }
  for (const a of agentes ?? []) if (a.estado === 'parado' && !conversas.has(a.conversa))
    lista.push({id:a.id, n:1, onde:a.bot ?? a.projeto, tarefa:a.bot ? a.projeto : a.tarefa, pergunta:limpa(pergunta(a.msg) || a.msg || 'Parado, esperando você',110), desde:a.desde, msg:a.msg});
  return lista.sort((a,b) => a.desde-b.desde);
}

const ESTADO = {working:'trabalhando', blocked:'parado', waiting:'parado'};
export function agentes(worktrees, agora, conversas = {}) {
  const todos = worktrees.flatMap(w => (w.agents ?? []).map(a => {
    const projeto = limpa(w.repo === 'Bots' ? w.displayName : w.repo,40), titulo = limpa(a.activity?.title || a.taskTitle || a.conversationName,52);
    // Conversa de bot: o título em destaque e o bot como apoio. A principal é uma por bot, e aí o nome dele basta.
    const bot = w.repo === 'Bots' && conversas[a.orcaSessionId] !== undefined ? projeto : undefined, assunto = bot && conversas[a.orcaSessionId];
    return {id:a.paneKey, conversa:a.orcaSessionId, bot, projeto: assunto || projeto, tarefa: assunto ? bot : bot ? 'conversa principal' : titulo && titulo !== projeto ? titulo : limpa(a.lastAssistantMessage,52) || 'Conversa',
      estado: ESTADO[a.state] ?? (a.interrupted ? 'interrompido' : 'terminou'), desde:a.stateStartedAt, msg:limpa(a.lastAssistantMessage)};
  }));
  const peso = {parado:0, trabalhando:1, interrompido:2, terminou:2};
  return todos.filter(a => peso[a.estado] < 2 || agora-a.desde < 12*H)
    .sort((a,b) => peso[a.estado]-peso[b.estado] || b.desde-a.desde);
}

// Mantido o ritmo médio desde o início da janela, quando acaba? Antes de 5% da janela ou do uso, não há base para avisar.
export function ritmo({usado, reset, dur}, lida) {
  const ini = reset-dur, passou = lida-ini;
  if (passou < dur*.05 || usado < 5) return {pouco:true};
  const fim = ini+passou*100/usado;
  return reset-fim > dur*.05 ? {fim} : {}; // diferença menor que 5% da janela é ruído
}

// Janela que já virou não vale mais: o número é da janela anterior.
export function janela(usado, reset, dur, lida, agora) {
  if (!Number.isFinite(usado) || !(reset > agora) || !(dur > 0)) return null;
  return {resta:Math.max(0,Math.min(100,Math.round(100-usado))), reset, ...ritmo({usado,reset,dur},lida)};
}

// Estado ruim só vale na segunda leitura seguida; voltar ao normal vale na hora.
export function site(antes, r, agora) {
  const lido = r.erro ? 'fora' : r.status === 401 || r.status === 403 ? 'senha' : r.status >= 400 ? 'fora' : r.ms > 2000 ? 'lento' : 'ok';
  const a = antes ?? {estado:'sem', desde:agora}, base = {ms:r.ms ?? null};
  if (lido === a.estado) return {...base, estado:lido, desde:a.desde};
  if (lido === 'ok' || lido === 'senha' || a.suspeita === lido) return {...base, estado:lido, desde: lido === a.suspeita ? a.suspeitaDesde : agora};
  return {...base, estado:a.estado, desde:a.desde, suspeita:lido, suspeitaDesde:agora};
}

// Todos falharam juntos: só é falta de internet se um endereço de fora também falhar. Senão, o servidor caiu.
export const semInternet = async (rs, visita) => rs.every(r => r.erro) && !!(await visita()).erro;

// Lê a última rodada do log real. "concluido OK" com ERRO ou AVISO no meio não é OK.
export function backup(linhas, agora) {
  const quando = l => Date.parse(l.slice(0,30).trim().split(' ')[0]);
  const ini = linhas.findLastIndex(l => /\] .*iniciando/.test(l)), r = linhas.slice(Math.max(ini,0));
  if (!r.length) return {estado:'ruim', em:null, nota:'Nenhuma cópia nas últimas 50 horas'};
  const fim = r.findLast(l => /conclu[ií]d/i.test(l)), em = quando(fim ?? r[0]);
  const erros = r.filter(l => /\b(ERRO|ERROR|FALH\w*|AVISO|WARN\w*)\b/i.test(l));
  if (r.some(l => /job failed/.test(l))) return {estado:'ruim', em, nota:'A cópia falhou'};
  if (!fim) return agora-em < 2*H ? {estado:'atento', em, nota:'Cópia em andamento'} : {estado:'ruim', em, nota:'Começou e não terminou'};
  if (agora-em > 26*H) return {estado:'ruim', em, nota:'Mais de um dia sem cópia'};
  const limpeza = erros.filter(l => /reten[cç][aã]o/i.test(l)).length;
  if (erros.length > limpeza) return {estado: erros.some(l => /ERRO|FALH/i.test(l) && !/reten[cç]/i.test(l)) ? 'ruim' : 'atento', em, nota:'Cópia incompleta ou com aviso: veja o log'};
  if (limpeza) return {estado:'atento', em, nota:'Cópia feita, mas a limpeza das antigas falhou'};
  return /OK\b/.test(fim) ? {estado:'bom', em, nota:''} : {estado:'atento', em, nota:'Terminou com aviso'};
}

export function servidor(saida, agora, backups = []) {
  const s = {}; let k;
  for (const l of saida.split('\n')) l.startsWith('@') ? s[k = l.slice(1).trim()] = [] : l.trim() && s[k]?.push(l);
  const v = s.cpu[0].trim().split(/\s+/), m = s.mem[0].trim().split(/\s+/).map(Number), d = s.disco[0].match(/(\d+)%/);
  const cs = s.docker.map(l => { const [nome,estado,saude,em] = l.split('|'); return {nome, bom: estado === 'running' && !/unhealthy/.test(saude), em:Date.parse(em.slice(0,19).replace(' ','T')+'Z')}; });
  const r = {cpu:100-Number(v[14]), mem:Math.round(m[2]*100/m[1]), disco:Number(d[1]), rodando:cs.filter(c=>c.bom).length, total:cs.length,
    ruins:cs.filter(c=>!c.bom).map(c=>c.nome), deploy:Object.fromEntries(cs.map(c=>[c.nome,c.em])), backups:backups.map((b,i) => ({nome:b.nome,...backup(s['b'+i] ?? [],agora)}))};
  if (![r.cpu,r.mem,r.disco].every(Number.isFinite) || !cs.length) throw new Error('formato');
  return r;
}

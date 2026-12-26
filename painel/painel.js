'use strict';
// ---- montagem segura: tudo o que entra em h`` é escapado, menos outro h`` ----
class Html { constructor(t){ this.t = t; } }
const ESC = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const cru = v => v == null || v === false ? '' : v instanceof Html ? v.t : Array.isArray(v) ? v.map(cru).join('') : String(v).replace(/[&<>"']/g, c => ESC[c]);
const h = (s, ...v) => new Html(s.reduce((a,t,i) => a+cru(v[i-1])+t));
const $ = s => document.querySelector(s);

const DES = {sem:h`<circle cx="12" cy="12" r="9.5" stroke-dasharray="3.4 3.4"/><path d="M9.4 9.6a2.7 2.7 0 1 1 3.6 2.6c-.7.3-1 .7-1 1.5M12 17v.1"/>`, trabalhando:h`<path d="M7 4.5 19 12 7 19.5z"/>`, parado:h`<path d="M8 5v14M16 5v14"/>`, terminou:h`<path d="m4.5 12.5 5 5L19.5 7"/>`, interrompido:h`<path d="M6 6h12v12H6z"/>`,
  ok:h`<circle cx="12" cy="12" r="9.5"/><path d="m7.5 12.3 3.2 3.2 5.8-6.5"/>`, lento:h`<path d="M12 3 22 20.5H2z"/><path d="M12 10v4.5M12 17.5v.1"/>`, fora:h`<circle cx="12" cy="12" r="9.5"/><path d="m8.5 8.5 7 7M15.5 8.5l-7 7"/>`, senha:h`<path d="M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3"/>`};
const ic = n => h`<svg viewBox="0 0 24 24" aria-hidden="true">${DES[n]}</svg>`;
const SITE = {sem:['sem','sem leitura'], ok:['bom','no ar'], lento:['atento','lento'], fora:['ruim','fora do ar'], senha:['sem','pede senha']};
const COR = {trabalhando:'trab', parado:'voce', terminou:'fraco', interrompido:'fraco'};
const LOGO = h`<img class="logo" alt="${document.title}" src="logo.png">`;

const MIN = 60e3, DIA = 1440;
let AG = Date.now(), aba = location.hash === '#vps' ? 'vps' : 'agora', d = null;
const dois = n => String(n).padStart(2,'0');
const hora = t => { const x = new Date(t); return x.getHours()+'h'+(x.getMinutes() ? dois(x.getMinutes()) : ''); };
const dur = ms => { const m = Math.max(0,Math.floor(ms/MIN)); if (m < 60) return m+' min'; if (m < DIA) return Math.floor(m/60)+'h'+(m%60 ? dois(m%60) : ''); const r = Math.floor(m%DIA/60); return Math.floor(m/DIA)+'d'+(r && m < 7*DIA ? ' '+r+'h' : ''); };
const faz = ms => ms < MIN ? 'agora' : dur(ms), ha = ms => ms < MIN ? 'agora' : 'há '+dur(ms);
const dia = t => { const z = x => new Date(x).setHours(0,0,0,0), n = Math.round((z(t)-z(AG))/864e5); return n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n === -1 ? 'ontem' : n > 1 && n < 7 ? new Date(t).toLocaleDateString('pt-BR',{weekday:'long'}).replace('-feira','') : 'dia '+new Date(t).getDate(); };
const ultima = f => f.lida ? `última às ${hora(f.lida)}${dia(f.lida) === 'hoje' ? '' : ' de '+dia(f.lida)}` : 'nenhuma ainda';
const semLeitura = f => h`<span class="sem">${ic('sem')} Sem leitura, ${ultima(f)}</span>`;
const barra = (v,cor) => h`<span class="trilho ${cor}"><u data-v="${v}"></u></span>`;

// ---- aba Agora ----
const quantas = () => d.espera.dado.reduce((t,x) => t+x.n,0); // perguntas, não itens
function farol(){
  const e = d.espera, n = quantas(), [p,...resto] = e.dado, faltam = n-Math.min(e.dado.length,4);
  if (d.caiu) return h`<section class="farol parou" data-k="farol-caiu"><h1 data-ess class="sem">${ic('sem')} Sem conexão com o PC</h1><p>${d.agora ? `Última leitura às ${hora(d.agora)}. ` : ''}Confira se o PC está acordado. O painel volta sozinho.</p></section>`;
  if (n) return h`<section class="farol voce" data-k="farol-voce"><i class="sopro"></i><h1 data-ess>${n === 1 ? '1 pergunta espera você' : n+' perguntas esperam você'}</h1>
    <button class="foco" data-k="${p.id}" data-a="${p.id}"><b data-ess class="${p.pergunta.length > 70 ? 'longa' : ''}">${p.pergunta}</b><span>${p.onde}, ${p.tarefa}, ${ha(AG-p.desde)}</span></button>
    <div class="fila">${resto.slice(0,3).map(a => h`<button data-k="${a.id}" data-m data-a="${a.id}"><b class="nq">${a.onde}</b><span class="uma">${a.pergunta}</span><span class="fim nq">${faz(AG-a.desde)}</span></button>`)}${(faltam > 0 || !e.ok) && h`<p>${[faltam > 0 && `e mais ${faltam}`, !e.ok && 'parte das fontes sem leitura: pode haver outras'].filter(Boolean).join('; ')}</p>`}</div></section>`;
  if (!e.ok) return h`<section class="farol parou" data-k="farol-sem"><h1 data-ess class="sem">${ic('sem')} Sem leitura do Orca</h1><p>Não dá para saber se alguém espera você. Leitura completa: ${ultima(e)}.</p></section>`;
  const t = d.agentes.dado.filter(a => a.estado === 'trabalhando').length;
  return h`<section class="farol calmo" data-k="farol-calmo"><i class="sinal"></i><i class="sinal"></i><i class="sinal"></i><h1 data-ess>${t ? 'Tudo andando' : 'Tudo quieto'}</h1><p>${t ? `${t} ${t === 1 ? 'agente trabalhando' : 'agentes trabalhando'}. ` : 'Nenhum agente trabalhando. '}Ninguém espera você.</p></section>`;
}
const corta = (t,n) => t.length <= n ? t : t.slice(0,n-1).replace(/\s+\S*$/,'')+'…';
function agenda(){ const g = d.agenda;
  if (!g.ok) return h`<p class="agenda">Agenda<br>${semLeitura(g)}</p>`;
  const e = g.dado; if (!e.em) return h`<p class="agenda fraco">Nenhum compromisso nos próximos 7 dias</p>`;
  const falta = e.em-AG, q = dia(e.em);
  return h`<p class="agenda" data-k="ag${e.em}"><b>${e.nome}</b><br>${falta < MIN ? `agora, até ${hora(e.fim)}` : q === 'hoje' ? `às ${hora(e.em)}, em ${dur(falta)}` : `${q} às ${hora(e.em)}`}</p>`; }
const CABEM = 5; // quem espera já está no farol
function lista(){ const g = d.agentes;
  if (!g.ok) return h`<div class="ags"><p>${semLeitura(g)}</p></div>`;
  const fora = new Set(d.espera.dado.map(x => x.id)), todos = g.dado.filter(a => !fora.has(a.id)), l = todos.slice(0,CABEM), mais = todos.slice(CABEM).filter(a => a.estado !== 'terminou' && a.estado !== 'interrompido').length;
  return h`<div class="ags">${l.map(a => h`<button data-k="${a.id}" data-m data-s="${a.estado}" data-a="${a.id}"><span class="${COR[a.estado]}">${ic(a.estado)}</span><b class="uma">${a.projeto}</b><span class="t">${faz(AG-a.desde)}</span><small class="uma"><span class="${COR[a.estado]}">${a.estado}</span>, ${a.tarefa}</small></button>`)}${!l.length && h`<p class="fraco">Nenhum agente nas últimas 12 horas</p>`}${mais > 0 && h`<p class="fraco">e mais ${mais} trabalhando</p>`}</div>`; }
const tom = j => j.resta < 15 ? 'ruim' : j.fim ? 'atento' : 'bom';
function assinatura(nome, f){
  if (!f.ok) return h`<section><h2>${nome}</h2><p class="meta">${semLeitura(f)}</p></section>`;
  const {curta,semana} = f.dado, aviso = (r,j) => j?.fim && h`<p class="meta ${tom(j)}">${ic('lento')} ${r} ${dia(j.fim) === 'hoje' ? '' : dia(j.fim)+' '}às ${hora(j.fim)}, ${dur(j.reset-j.fim)} antes do reset</p>`;
  const linha = (r,j,k) => j ? h`<div class="jan"><span>${r}</span>${barra(j.resta,tom(j))}<b class="${tom(j)}" data-ess data-n>${j.resta}%</b></div>` : h`<div class="jan"><span>${r}</span><span class="sem">${ic('sem')} sem leitura</span></div>`;
  const avisos = [aviso('5 horas acabam',curta), aviso('Semana acaba',semana)].filter(Boolean), pouco = curta?.pouco || semana?.pouco;
  return h`<section><h2>${nome}: quanto resta</h2>${linha('5 horas',curta)}${linha('Semana',semana)}
    ${avisos.length < 2 && h`<p class="meta fraco extra">${[curta && `Reset em ${dur(curta.reset-AG)}`, semana && `semana, ${dia(semana.reset)} às ${hora(semana.reset)}`].filter(Boolean).join('; ')}</p>`}
    ${avisos.length ? avisos : (curta || semana) && h`<p class="meta ${pouco ? 'fraco' : 'bom'}">${pouco ? 'Pouco uso para prever o ritmo' : 'Nesse ritmo, dura até o reset'}</p>`}</section>`; }
const prod = () => d.sites.dado.projetos.filter(p => p.prod);
const em = e => prod().filter(p => p.prod.estado === e);
const contagem = () => { const n = prod().length, ar = em('ok').length+em('lento').length, s = em('sem').length+em('senha').length; return !n ? 'Nenhum projeto em produção' : `${ar} de ${n} no ar${s ? `, ${s} sem leitura` : ''}`; };
function irVps(){ const s = d.sites; if (!s) return ''; // homologação fica só na aba VPS
  if (!s.ok) return h`<button class="ir" data-aba="vps"><span>VPS</span><b data-ess class="sem">${ic('sem')} Sem leitura</b><span>${ultima(s)}</span></button>`;
  const f = em('fora'), l = em('lento'), ruim = d.servidor?.dado?.backups.find(b => b.estado === 'ruim');
  return h`<button class="ir ${f.length > 0 && 'caiu'}" data-k="ir" data-s="${f.length ? 'fora' : 'ok'}" data-aba="vps"><span>Projetos na VPS, às ${hora(s.lida)}</span><b data-ess>${f.length ? (f.length === 1 ? f[0].nome : f.length+' projetos')+' fora do ar' : contagem()}</b><span>${f.length ? `${ha(AG-f[0].prod.desde)}. ${contagem()}` : l.length ? h`<span class="atento">${ic('lento')} ${corta(l.map(p => p.nome).join(', '),30)}: lento</span>` : ruim ? h`<span class="ruim">${ic('fora')} Backup com problema</span>` : d.servidor ? 'Ver projetos e servidor' : 'Ver projetos'}</span></button>`; }

// ---- rodapé ----
function rodape(){ const n = quantas(), m = d.maquina, x = m.dado, q = x && Math.max(x.cpu,x.mem,x.video ?? 0) >= 85, chama = aba === 'vps' && n > 0;
  return h`<nav class="pe" data-k="pe"><i class="pilula"></i><button data-aba="agora" ${aba === 'agora' ? h`aria-current="page"` : ''} class="${chama && 'chama'}">Agora${chama ? `: ${n} ${n === 1 ? 'espera' : 'esperam'} você` : ''}</button>${d.sites && h`<button data-aba="vps" ${aba === 'vps' ? h`aria-current="page"` : ''}>VPS</button>`}
    <div class="maq ${q && 'q'}">${aba === 'vps' && !q ? '' : !x ? h`<span>Este PC: ${semLeitura(m)}</span>` : h`${q && h`<b>Este PC: ${x.culpado ? `${x.culpado} pesa ${x.uso}` : 'uso alto'}</b>`}<span class="${q && 'extra'}">CPU ${x.cpu}%</span><span class="${q && 'extra'}">Memória ${x.mem}%</span><span class="${q && 'extra'}">Vídeo ${x.video === null ? 'sem leitura' : x.video+'%'}</span>${!q && x.culpado && h`<span class="extra">Mais pesado: ${x.culpado}, ${x.uso}</span>`}`}</div></nav>`; }

// ---- aba VPS ----
const GRAVE = {fora:3, sem:2, lento:1, senha:0, ok:0};
function frase(){ const f = em('fora'), s = em('sem'), l = em('lento'), hm = d.sites.dado.projetos.filter(p => p.hml && GRAVE[p.hml.estado]), nomes = x => corta(x.map(p => p.nome).join(', '),52);
  const nota = [contagem(), hm.length ? `Homologação com problema: ${nomes(hm)}` : d.sites.dado.projetos.some(p => p.hml) && 'Homologação sem problema'].filter(Boolean).join('. ');
  if (f.length) return ['ruim','fora', f.length === 1 ? `${f[0].nome} fora do ar ${ha(AG-f[0].prod.desde)}` : `${f.length} projetos fora do ar`, nota];
  if (s.length) return ['','sem',`Sem leitura: ${nomes(s)}`,nota];
  if (l.length) return ['','lento',`No ar, mas lento: ${nomes(l)}`,nota];
  return ['calmo','ok','Nenhum projeto fora do ar',nota]; }
function celula(p, junto){ const g = Math.max(p.prod ? GRAVE[p.prod.estado] : 0, p.hml ? GRAVE[p.hml.estado] : 0), a = p.prod && (GRAVE[p.prod.estado] || !g) ? p.prod : p.hml ?? p.prod, s = SITE[a.estado];
  const dep = x => !d.servidor ? '' : x?.deploy ? `deploy ${ha(AG-x.deploy)}` : 'deploy sem leitura';
  const amb = (r,x) => x && h`<span class="${SITE[x.estado][0]}">${ic(x.estado)} ${r}: ${SITE[x.estado][1]}${GRAVE[x.estado] ? ` ${ha(AG-x.desde)}` : ''}${x.estado === 'lento' && x.ms ? `, ${(x.ms/1e3).toFixed(1).replace('.',',')} s` : ''}</span>`;
  const est = `${p.prod?.estado}/${p.hml?.estado}`;
  if (g && junto) return h`<div class="cel" data-k="${p.nome}" data-m data-s="${est}"><span class="${s[0]}">${ic(a.estado)}</span><b>${p.nome}</b><small>${a === p.hml && 'homologação '}${s[1]}<span class="extra"> ${ha(AG-a.desde)}</span></small></div>`;
  if (g) return h`<div class="cel prob ${p.prod?.estado === 'fora' && 'caiu'}" data-k="${p.nome}" data-m data-s="${est}"><b>${p.nome}</b>${amb('Produção',p.prod)}${amb('Homologação',p.hml)}<span class="fim">${dep(p.prod ?? p.hml)}</span></div>`;
  return h`<div class="cel" data-k="${p.nome}" data-m data-s="${est}"><span class="${s[0]}">${ic(a.estado)}</span><b>${p.nome}</b><small>${a.estado === 'senha' ? h`pede senha<span class="extra">, sem leitura</span>` : h`${!p.prod && 'homologação'}${d.servidor && h`<span class="extra">${!p.prod && ', '}deploy ${a.deploy ? dur(AG-a.deploy) : '?'}</span>`}`}</small></div>`; }
function vps(){ const s = d.sites, v = d.servidor, x = v?.dado, uso = (r,n) => { const c = n >= 90 ? 'ruim' : n >= 80 ? 'atento' : ''; return h`<div class="uso"><span>${r}</span>${barra(n,c || 'trab')}<b class="${c}">${n}%</b></div>`; };
  const [t,i,txt,nota] = d.caiu ? ['','sem','Sem conexão com o PC','Confira se o PC está acordado. O painel volta sozinho.'] : s.ok ? frase() : ['','sem','Sem leitura dos projetos',ultima(s)];
  const g = p => Math.max(p.prod ? GRAVE[p.prod.estado]*2 : 0, p.hml ? GRAVE[p.hml.estado] : 0), B = {bom:['bom','ok'], atento:['atento','lento'], ruim:['ruim','fora']};
  const lst = s.ok ? [...s.dado.projetos].sort((a,b) => g(b)-g(a)) : [];
  const junto = lst.filter(g).length > 4; // queda geral: uma faixa por projeto não caberia
  return h`<section class="res ${t}" data-k="res"><div><h1 data-ess>${ic(i)} ${txt}</h1><p>${nota}</p></div><p class="fim nq extra">${s.lida ? h`Leitura às ${hora(s.lida)}` : ''}</p>${LOGO}</section>
    <section class="proj ${lst.length > 15 && 'cheio'}" data-k="proj">${lst.map(p => celula(p,junto))}</section>
    <section class="serv" data-k="serv">${v && h`<h2>Servidor</h2>${x ? h`${uso('CPU',x.cpu)}${uso('Memória',x.mem)}${uso('Disco',x.disco)}<p class="${x.ruins.length ? 'ruim' : 'bom'}">${ic(x.ruins.length ? 'fora' : 'ok')} ${x.rodando} de ${x.total} containers bem</p>${x.ruins.length > 0 && h`<p class="extra">${corta(x.ruins.join(', '),50)}</p>`}` : h`<p>${semLeitura(v)}</p>`}`}
      ${v && x?.backups.length !== 0 && h`<h2>Backup</h2>${x ? x.backups.map(b => h`<p class="${B[b.estado][0]}">${ic(B[b.estado][1])} ${b.nome}: ${b.em ? `${dia(b.em)}, ${hora(b.em)}` : 'sem cópia'}</p>${b.nota && h`<p class="fraco">${b.nota}</p>`}`) : h`<p>${semLeitura(v)}</p>`}`}
      <h2>Certificados</h2>${!s.ok ? h`<p>${semLeitura(s)}</p>` : s.dado.certs.length ? s.dado.certs.slice(0,3).map(c => h`<p class="ruim">${ic('lento')} ${c[0]}: ${c[1] < 0 ? 'vencido' : `vence em ${c[1]} dias`}</p>`) : h`<p class="bom">${ic('ok')} Nenhum vence em 21 dias</p>`}</section>${rodape()}`; }
const agora = () => h`${farol()}<section class="lado" data-k="lado"><div class="topo"><span class="hora">${hora(AG).replace(/h$/,'h00').replace('h',':')}</span><span class="fim">${LOGO}</span></div>${agenda()}${lista()}</section>
  <div class="base" data-k="base">${assinatura('Claude',d.claude)}${assinatura('Codex',d.codex)}${irVps()}</div>${rodape()}`;

// ---- movimento: só transform e opacity, sempre interrompível ----
const calmo = matchMedia('(prefers-reduced-motion:reduce)');
let quieto = false; // a checagem automática liga
const SAI = 'cubic-bezier(.23,1,.32,1)', ANDA = 'cubic-bezier(.77,0,.175,1)';
function anima(el, quadros, op){ if (quieto) return; if (calmo.matches) { if (quadros.every(q => q.opacity === undefined)) return; quadros = quadros.map(({opacity}) => ({opacity:opacity ?? 1})); }
  return el.animate(quadros,{easing:SAI, ...op}); }
// Cópia que só termina de sair, de onde o elemento estava.
function fantasma(el, r){ if (quieto || !r) return; const m = $('main').getBoundingClientRect(), c = el.cloneNode(true);
  for (const x of [c,...c.querySelectorAll('*')]) for (const a of ['data-k','data-a','data-aba','data-m','data-s','id']) x.removeAttribute(a);
  c.setAttribute('data-f',''); c.setAttribute('aria-hidden','true'); c.inert = true;
  Object.assign(c.style,{position:'fixed',left:r.left-m.left+'px',top:r.top-m.top+'px',width:r.width+'px',height:r.height+'px',margin:0,pointerEvents:'none',zIndex:2});
  $('main').append(c); const a = anima(c,[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-10px) scale(.98)'}],{duration:180,fill:'forwards'}); a ? a.finished.catch(()=>{}).then(() => c.remove()) : c.remove(); }

// ---- troca só o que mudou, mantendo os elementos vivos ----
function morfa(a, b, saem){
  for (const {name,value} of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name,value);
  for (const {name} of [...a.attributes]) if (!b.hasAttribute(name) && name !== 'style') a.removeAttribute(name);
  const chaves = new Map([...a.children].filter(c => c.dataset.k).map(c => [c.dataset.k,c])); let v = a.firstChild;
  for (const n of [...b.childNodes]) { const k = n.dataset?.k;
    while (v?.dataset?.f !== undefined) v = v.nextSibling;
    const par = k ? chaves.get(k) : v && v.nodeType === n.nodeType && v.nodeName === n.nodeName && !v.dataset?.k ? v : null;
    if (!par || par.nodeName !== n.nodeName) { a.insertBefore(n,v); continue; }
    if (par === v) v = v.nextSibling; else a.insertBefore(par,v);
    if (n.nodeType === 3) { if (par.data !== n.data) par.data = n.data; } else morfa(par,n,saem); }
  while (v) { const p = v.nextSibling; if (v.dataset?.f === undefined) { if (v.dataset?.k) saem.push(v); v.remove(); } v = p; }
}

let ultimo = '', forma = '', primeira = true;
function mostra(){
  const t = cru(aba === 'vps' ? vps() : agora()), m = $('main'); if (t === ultimo && m.className === aba) return; ultimo = t;
  const troca = m.className !== aba && !primeira, antes = new Map();
  if (!quieto) for (const e of m.querySelectorAll('[data-k],[data-n]')) antes.set(e,{r:e.getBoundingClientRect(), s:e.dataset.s, t:e.dataset.n !== undefined && e.textContent, p:e.parentNode});
  const novo = document.createElement('main'); novo.innerHTML = t; novo.className = aba;
  const saem = []; morfa(m, novo, saem);
  const f = aba+t.replace(/\d+/g,'0'); if (f !== forma || transborda()) { forma = f; ajusta(); }
  for (const u of m.querySelectorAll('[data-v]')) u.style.transform = `scaleX(${u.dataset.v/100})`;
  const atual = $('nav [aria-current]'), pil = $('.pilula'); pil.style.width = atual.offsetWidth+'px'; pil.style.transform = `translateX(${atual.offsetLeft}px)`;
  if (quieto) return;
  if (primeira || troca) { // aba: entra pelo lado para onde se foi
    primeira = false; [...m.children].filter(e => e.tagName !== 'NAV').forEach((e,i) => anima(e,[{opacity:0,transform:`translateX(${troca ? aba === 'vps' ? 24 : -24 : 0}px)`},{opacity:1,transform:'none'}],{duration:260,delay:i*40,fill:'backwards'})); return; }
  for (const e of saem) if (!saem.some(o => o !== e && o.contains(e))) fantasma(e, antes.get(e)?.r);
  for (const e of m.querySelectorAll('[data-k],[data-n]')) { const a = antes.get(e);
    if (!a) { if (e.dataset.k?.startsWith('farol')) entraFarol(e); else if (!e.closest('.farol') || antes.has(e.closest('.farol'))) anima(e,[{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'none'}],{duration:320,delay:60,fill:'backwards'}); continue; }
    if (e.dataset.m !== undefined) { e._m?.cancel(); const r = e.getBoundingClientRect(), x = a.r.left-r.left, y = a.r.top-r.top;
      if (Math.abs(x)+Math.abs(y) > 3) e._m = Math.abs(x) < 3 || a.s !== e.dataset.s ? anima(e,[{transform:`translateY(${y}px)`},{transform:'none'}],{duration:420,easing:ANDA})
        : anima(e,[{opacity:0},{opacity:1}],{duration:420}); } // quem só mudou de coluna reaparece no lugar, sem cruzar a tela
    if (a.s !== e.dataset.s) mudou(e);
    if (a.t !== false && a.t !== e.textContent) { const sobe = parseFloat(e.textContent) > parseFloat(a.t) ? 1 : -1; anima(e,[{opacity:0,transform:`translateY(${sobe*45}%)`},{opacity:1,transform:'none'}],{duration:380}); } }
}
// Alguém passou a esperar: presença, uma vez. A calma volta mais devagar.
function entraFarol(e){ const voce = e.classList.contains('voce');
  anima(e,[{opacity:0,transform:voce ? 'scale(.94)' : 'none'},{opacity:1,transform:'none'}],{duration:voce ? 520 : 700});
  if (voce) anima(e.querySelector('.sopro'),[{opacity:.9},{opacity:0}],{duration:1500,easing:'ease-out'});
  [...e.children].filter(x => x.tagName !== 'I').forEach((x,i) => anima(x,[{opacity:0,transform:'translateY(18px)'},{opacity:1,transform:'none'}],{duration:480,delay:120+i*70,fill:'backwards'})); }
// Mudou de estado: um brilho que passa, e o ícone que acabou de trabalhar fecha com um arremate.
function mudou(e){ if (quieto) return; anima(e,[{opacity:.38},{opacity:0}],{duration:1100,easing:'ease-out',pseudoElement:'::after'});
  const s = e.querySelector('svg'); if (s) anima(s,[{opacity:.2,transform:'scale(.6)'},{opacity:1,transform:'scale(1.18)',offset:.6},{opacity:1,transform:'none'}],{duration:460}); }
// Sinal de vida: um só relógio, com descanso entre um sopro e outro, para a tela ficar parada na maior parte do tempo.
let volta = 0;
function vida(){ if (document.hidden || quieto || calmo.matches) return; volta++;
  const s = $('.sopro'); if (s) anima(s,[{opacity:0},{opacity:.55},{opacity:0}],{duration:4200,easing:'ease-in-out'});
  document.querySelectorAll('.ags .trab svg').forEach((e,i) => anima(e,[{opacity:1,transform:'none'},{opacity:.45,transform:'translateX(2px)'},{opacity:1,transform:'none'}],{duration:1500,delay:i*80,easing:'ease-in-out'}));
  const p = 3.7*parseFloat(getComputedStyle(document.documentElement).fontSize), q = document.querySelectorAll('.sinal')[volta%3];
  if (q) anima(q,[{opacity:0,transform:'none'},{opacity:.9,transform:`translate(${p}px,0)`,offset:.25},{opacity:.9,transform:`translate(${3*p}px,0)`,offset:.6},{opacity:.9,transform:`translate(${3*p}px,${p}px)`,offset:.8},{opacity:0,transform:`translate(${3*p}px,${2*p}px)`}],{duration:4600,easing:'linear'}); }
setInterval(vida,9000);

// ---- tamanho: encolhe tudo por igual até caber, em vez de cortar ----
function transborda(){ const m = $('main'), p = parseFloat(getComputedStyle(m).paddingRight)-1;
  return m.scrollHeight > m.clientHeight || m.scrollWidth > m.clientWidth || [...m.children].some(c => c.dataset.f === undefined && (c.scrollWidth > c.clientWidth+1 || c.offsetLeft+c.offsetWidth > m.clientWidth-p || c.offsetTop+c.offsetHeight > m.clientHeight-p)); }
function ajusta(){ const r = document.documentElement, usa = ([col,aperto],k) => { r.dataset.col = col; r.dataset.aperto = aperto; r.style.setProperty('--k',k); };
  let melhor = [0]; // letra grande em tela pequena: tenta duas colunas e depois esconde o que é secundário
  for (const jeito of aba === 'vps' ? [[3,0],[2,0],[3,1],[2,1]] : [[3,0],[3,1]]) { let k = 1; usa(jeito,k); while (k > .6 && transborda()) usa(jeito,k = +(k-.01).toFixed(2));
    if (k >= melhor[0]) melhor = [k,jeito]; if (k >= .8) break; }
  usa(melhor[1],melhor[0]); }

// ---- dados: pergunta ao PC a cada 3 s; sem resposta por 12 s, nada na tela finge ser atual ----
let ultimaBoa = 0, pedindo = false;
const VAZIO = f => ({ok:false, lida:f?.lida ?? null, dado:null});
function aplica(x){ d = x; if (!d.sites) aba = 'agora'; AG = x.caiu ? Date.now() : x.agora; mostra(); }
function caiu(){ const f = d ?? {}; aplica({...Object.fromEntries(['agentes','claude','codex','agenda','maquina','sites','servidor'].map(n => [n,f[n] === null ? null : VAZIO(f[n])])), espera:{ok:false,lida:f.espera?.lida ?? null,dado:[]}, agora:f.agora ?? 0, versao:f.versao, caiu:true}); }
async function busca(){ if (pedindo || quieto || document.hidden) return; pedindo = true;
  try { const r = await fetch('/estado',{cache:'no-store',signal:AbortSignal.timeout(4000)}); if (!r.ok) throw 0; const x = await r.json();
    if (d?.versao && d.versao !== x.versao) return location.reload(); // o painel foi atualizado no PC
    ultimaBoa = performance.now(); aplica(x); }
  catch { if (d?.caiu) aplica(d); else if (performance.now()-ultimaBoa > 12000) caiu(); }
  finally { pedindo = false; } }
setInterval(busca,3000);

const caixa = $('dialog');
document.addEventListener('click', e => {
  const ir = e.target.closest('[data-aba]'); if (ir) { if (aba !== ir.dataset.aba) { aba = ir.dataset.aba; history.replaceState(null,'',aba === 'vps' ? '#vps' : '#'); mostra(); $('nav [aria-current]').focus({focusVisible:false}); } return; }
  if (e.target === caixa || e.target.closest('dialog button')) return caixa.close();
  const id = e.target.closest('[data-a]')?.dataset.a; if (!id) return;
  const q = d.espera.dado.find(x => x.id === id), a = d.agentes.dado?.find(x => x.id === id), x = q ?? a; if (!x) return;
  $('#dt').textContent = q ? q.onde+': '+q.tarefa : a.bot ? a.bot+(a.projeto === a.bot ? '' : ': '+a.projeto) : a.projeto+': '+a.tarefa;
  $('dialog p').textContent = q ? `Espera você ${ha(AG-q.desde)}. Responda no computador.` : `${{trabalhando:'Trabalhando',parado:'Parado',terminou:'Terminou',interrompido:'Interrompido'}[a.estado]} ${ha(AG-a.desde)}`;
  $('dialog .msg').innerHTML = cru(h`${(x.msg || !x.perguntas?.length) && h`<p>${x.msg || 'Nenhuma mensagem ainda.'}</p>`}${x.perguntas?.map(p => h`<h3>${p.texto}</h3><ul>${p.opcoes.map(o => h`<li>${o.texto}${o.boa && h` <i>recomendada</i>`}${o.detalhe && h`<small>${o.detalhe}</small>`}</li>`)}</ul>`)}`);
  caixa.showModal(); $('dialog .msg').scrollTop = 0;
});
addEventListener('resize', () => { if (d) { ajusta(); mostra(); } }); document.fonts.addEventListener('loadingdone', () => { if (d) ajusta(); });
// A tela fica acesa enquanto o painel está visível; não muda nenhuma configuração do tablet.
const acesa = () => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); };
document.addEventListener('visibilitychange', () => { acesa(); if (!document.hidden) busca(); }); acesa(); busca();

// Confere o painel real (abas Agora e VPS) em 7 telas, 9 cenários e 2 tamanhos de texto (normal e 30% maior): node testes/conferir.mjs [pasta para as imagens] [agora ou vps]
// Os cenários usam nomes e textos inventados, no tamanho máximo que o coletor deixa passar.
import {spawn} from 'node:child_process';
import CENARIOS from './cenarios.mjs';
import {mkdtempSync, rmSync, writeFileSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const TELAS = [[1536,960],[1536,900],[1536,820],[1280,800],[1340,800],[1480,924],[1200,700]], CENAS = Object.keys(CENARIOS);
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const fotos = process.argv[2], perfil = mkdtempSync(join(tmpdir(),'painel-'));

function medir() { // roda dentro da página
  const erros = [], W = innerWidth, H = innerHeight, textos = [];
  const diz = (t,e) => erros.push(t+': "'+(e.textContent||e.className).trim().replace(/\s+/g,' ').slice(0,60)+'"');
  const raiz = document.querySelector('dialog[open]') || document.querySelector('main');
  if (document.documentElement.scrollHeight>H || document.documentElement.scrollWidth>W || document.body.scrollHeight>H+2) erros.push('página rola');
  for (const e of raiz.querySelectorAll('*')) {
    if (e.closest('svg') || e.matches('.sinal,.sopro')) continue;
    const r = e.getBoundingClientRect(), rola = e.closest('.msg'); // só a mensagem pode rolar, e só para baixo
    if (r.left<-1||r.right>W+1||(!rola||e===rola)&&(r.top<-1||r.bottom>H+1)) diz('fora da tela',e);
    if (!e.matches('.uma') && getComputedStyle(e).display!=='inline' && (e.scrollWidth>e.clientWidth+1||(!rola&&getComputedStyle(e).overflowY!=='visible'&&e.scrollHeight>e.clientHeight+1))) diz('estoura a caixa',e);
    if (e.tagName==='BUTTON' && r.width>0 && (r.width<48||r.height<48)) diz('toque menor que 48px',e);
  }
  const anda = document.createTreeWalker(raiz,NodeFilter.SHOW_TEXT);
  while (anda.nextNode()) { const n = anda.currentNode, p = n.parentElement; if (!n.data.trim()) continue;
    const fs = parseFloat(getComputedStyle(p).fontSize), g = document.createRange(); g.selectNodeContents(n);
    if (fs<16) diz('letra de '+fs.toFixed(1)+'px',p);
    if (p.closest('[data-ess]') && fs<26) diz('essencial de '+fs.toFixed(1)+'px',p);
    for (const q of g.getClientRects()) { if (q.width<1) continue;
      const m = (q.top+q.bottom)/2, u = p.closest('.uma')?.getBoundingClientRect(), r = {l:q.left+1,r:Math.min(q.right-1,u?.right ?? 1e9), // reticências de propósito
        t:m-fs*.36,b:m+fs*.36,p}; // só a altura das letras
      const cx = p.closest('.msg')?.getBoundingClientRect(); if (cx && (r.t<cx.top||r.b>cx.bottom)) continue; // rolado para fora da vista
      const topo = document.elementFromPoint((r.l+r.r)/2,m);
      if (!topo || !(p.contains(topo)||topo.contains(p))) diz('texto coberto',p);
      for (let c=p; c && c!==raiz.parentElement; c=c.parentElement) { const k = c.getBoundingClientRect();
        if (getComputedStyle(c).display!=='inline' && (r.l<k.left-2||r.r>k.right+2||r.t<k.top-2||r.b>k.bottom+2)) { diz('texto sai de .'+(c.className||c.tagName),p); break; } }
      textos.push(r); } }
  textos.forEach((a,i) => textos.slice(i+1).forEach(b => { if (!(a.p===b.p&&a.p.closest('.uma'))&&a.l<b.r&&b.l<a.r&&a.t<b.b&&b.t<a.b) diz('sobreposto a "'+b.p.textContent.trim().slice(0,30)+'"',a.p); }));
  const blocos = raiz.matches('dialog') ? [] : [...raiz.children].map(e => [e,e.getBoundingClientRect()]);
  blocos.forEach(([a,x]) => { if (x.right>W-8||x.bottom>H-8) diz('invade a margem',a); });
  blocos.forEach(([a,x],i) => blocos.slice(i+1).forEach(([,y]) => { if (x.left<y.right-1&&y.left<x.right-1&&x.top<y.bottom-1&&y.top<x.bottom-1) diz('bloco sobreposto',a); }));
  return [...new Set(erros)];
}

const chrome = spawn(CHROME,['--headless=new','--remote-debugging-port=0','--no-first-run','--hide-scrollbars','--user-data-dir='+perfil,'about:blank'],{stdio:['ignore','ignore','pipe']});
const url = await new Promise((ok,nao) => { let s=''; chrome.stderr.on('data',d => { s+=d; const m=s.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); chrome.on('exit',()=>nao(new Error('Chrome não abriu'))); });
const ws = new WebSocket(url); await new Promise(ok => ws.onopen=ok);
let id = 0; const espera = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data), p = espera.get(m.id); if (p) { espera.delete(m.id); m.error ? p[1](new Error(m.error.message)) : p[0](m.result); } };
const cmd = (method,params={},sessionId) => new Promise((ok,nao) => { espera.set(++id,[ok,nao]); ws.send(JSON.stringify({id,method,params,sessionId})); });
const limite = setTimeout(() => { console.log('FALHA: a checagem travou'); chrome.kill(); process.exit(1); },55000);
let falhas = 0, telas = 0, janelas = 0, menor = 1;

await Promise.all((process.argv[3] ? [process.argv[3]] : ["agora","vps"]).flatMap(aba => [1,1.3].flatMap(escala => [0,1].map(async parte => {
  const {targetId} = await cmd('Target.createTarget',{url:'about:blank',newWindow:true});
  const {sessionId:s} = await cmd('Target.attachToTarget',{targetId,flatten:true});
  const js = async expression => { const r = await cmd('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},s); if (r.exceptionDetails) throw new Error(aba+': '+(r.exceptionDetails.exception?.description||'erro na página')); return r.result.value; };
  const mede = () => js('('+medir+')()');
  // imita o Chrome do Android: aumenta só o texto, não as medidas em rem; 16px é o piso de toda letra
  const sobe = raiz => escala===1 ? '' : `{const es=[...document.querySelectorAll('${raiz}')].filter(e=>!e.closest('svg'));es.forEach(e=>e.style.fontSize='');const rem=parseFloat(getComputedStyle(document.documentElement).fontSize),fs=es.map(e=>parseFloat(getComputedStyle(e).fontSize)/rem);es.forEach((e,i)=>e.style.fontSize='max('+(e.closest('[data-ess]')?26:16)*${escala}+'px,'+fs[i]*${escala}+'rem)');ajusta()}`;
  const AUMENTA = sobe('main *'), AUMENTA_CAIXA = sobe('dialog *');
  await cmd('Page.navigate',{url:new URL('../painel/index.html',import.meta.url).href},s);
  while (!await js('document.readyState==="complete"&&typeof aplica==="function"')) await new Promise(r=>setTimeout(r,50));
  await js('quieto=true;Promise.all([...document.fonts].map(f=>f.load())).then(()=>1)');
  await js('document.head.insertAdjacentHTML("beforeend","<style>*{transition:none!important}</style>")');
  const poe = c => js(`aba="${aba}";ultimo=forma="";$("main").innerHTML="";aplica(${JSON.stringify(CENARIOS[c])});${AUMENTA}`);
  for (const [width,height] of TELAS.filter((_,i) => i%2===parte)) { await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},s);
    for (const c of CENAS) {
      await poe(c);
      const erros = await mede(); telas++; const k = await js('+getComputedStyle(document.documentElement).getPropertyValue("--k")'); menor = Math.min(menor,k);
      if (fotos && (height===820||width===1200)) { writeFileSync(join(fotos,`${aba}-${c}-${width}-${escala}.png`),Buffer.from((await cmd('Page.captureScreenshot',{},s)).data,'base64')); console.log(aba,c,escala,'redução',Math.round((1-k)*100)+'%'); }
      const n = await js('[...document.querySelectorAll("main [data-a]")].filter(e=>e.offsetWidth).length');
      for (let i=0;i<n;i++) { await js(`[...document.querySelectorAll("main [data-a]")].filter(e=>e.offsetWidth)[${i}].click();${AUMENTA_CAIXA}`);
        if (!await js('caixa.open')) erros.push('toque '+i+' não abriu a mensagem'); else erros.push(...(await mede()).map(e=>'mensagem '+i+', '+e));
        await js('document.querySelector("dialog button").click()'); janelas++; }
      if (erros.length) { falhas++; console.log(`FALHA ${aba}, ${c}, ${width}x${height}, texto ${escala}\n  `+erros.join('\n  ')); }
    } }
  if (parte) return; // as regras de conteúdo bastam uma vez por aba e tamanho de texto
  const vale = async (o,expr) => { if (!await js(expr)) { falhas++; console.log(`FALHA ${aba}: ${o}`); } };
  if (aba==='agora') {
    await poe('fogo'); await vale('texto de agente virou HTML','!$("main img:not(.logo),main script")&&$(".foco").textContent.includes("<img")');
    await vale('produção fora do ar não aparece','$(".ir").classList.contains("caiu")');
    await vale('tocar em VPS não abre a aba','$(".ir").click();aba==="vps"&&$("nav").textContent.includes("esperam você")'); await js('aba="agora"');
    await poe('fogo'); await vale('não conta todas as perguntas ou não mostra a primeira','$("h1").textContent.startsWith("8 ")&&$(".foco b").textContent.includes("Dois cadastros")&&$(".fila p").textContent.includes("e mais 4")');
    await js('$(".foco").click()'); await vale('mensagem sem contexto, opções ou recomendada, ou texto virou HTML','$("dialog .msg p").textContent.length>400&&document.querySelectorAll("dialog h3").length===3&&document.querySelectorAll("dialog li").length===9&&$("dialog li i")&&!$("dialog img")'); await js('caixa.close()');
    await poe('calmo'); await vale('programa leve apareceu ou "0 min"','!/Mais pesado|null|\\b0 min/.test($("main").textContent)&&/agora/.test($(".ags .t").textContent)');
    await vale('ninguém espera e o laranja acendeu','$(".farol.calmo")&&!$(".farol.voce")');
    for (const c of ['queda','quedapoucos']) { await poe(c); await vale(c+': VPS inteira fora do ar não aparece','$(".ir").classList.contains("caiu")&&/projetos fora do ar/.test($(".ir").textContent)'); }
    await poe('sem'); await vale('sem leitura parece calmo ou mostra dado velho','$(".farol.parou")&&!$(".farol.calmo")&&!/%/.test($("main").textContent)&&/última às/.test($("main").textContent)');
    await js('caiu()'); await vale('sem conexão não avisa','/Sem conexão com o PC/.test($("h1").textContent)');
    await poe('semvps'); await vale('sem projetos, a VPS ainda aparece','!$(".ir")&&!/VPS/.test($("main").textContent)'); await js('caiu()'); await vale('sem projetos, a VPS voltou na queda','!/VPS/.test($("main").textContent)');
    // atualização mantém os elementos vivos: sem piscar
    await poe('normal'); await vale('atualização recriou a lista',`{window.b=$(".ags button");const x=structuredClone(d);x.agora+=60000;x.maquina.dado.cpu=77;aplica(x);b===$(".ags button")&&$(".maq").textContent.includes("77%")}`);
  } else {
    await poe('fogo'); await vale('projeto fora do ar não está no topo','$(".cel").classList.contains("caiu")&&/fora do ar/.test($("h1").textContent)');
    for (const [c,faixa] of [['queda',false],['quedapoucos',true]]) { await poe(c); await vale(c+': não lista todos fora do ar no formato certo',`(l=>l.length===d.sites.dado.projetos.length&&l.every(e=>/fora do ar/.test(e.textContent)&&e.classList.contains("prob")===${faixa}))([...document.querySelectorAll(".cel")])`); }
    await poe('semssh'); await vale('sem SSH, sobrou servidor, backup ou deploy','aba==="vps"&&!/Servidor|Backup|deploy/i.test($("main").textContent)&&/Certificados/.test($("main").textContent)'); await poe('fogo');
    await vale('pede senha parece no ar','[...document.querySelectorAll(".cel")].find(e=>e.dataset.k==="Painel interno").textContent.includes("pede senha")');
    await vale('backup com aviso parece bom','[...document.querySelectorAll(".serv p")].some(e=>e.classList.contains("atento")&&/Banco de dados/.test(e.textContent))');
  }
  await poe('normal'); await js('document.querySelector("main b").textContent="palavra ".repeat(300)');
  if (!(await mede()).length) { falhas++; console.log(`FALHA ${aba}: a checagem não acusou um texto gigante`); }
}))));
clearTimeout(limite);
await cmd('Browser.close').catch(()=>{});
await new Promise(r => chrome.exitCode!==null ? r() : chrome.on('exit',r));
try { if (existsSync(perfil)) rmSync(perfil,{recursive:true,maxRetries:5,retryDelay:200}); } catch {}
console.log(`${telas} telas e ${janelas} mensagens abertas; ${falhas} com falha; maior redução para caber: ${Math.round((1-menor)*100)}%`);
process.exit(falhas ? 1 : 0);

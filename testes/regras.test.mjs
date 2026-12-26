import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {quemEspera, agentes, conversa, pesa, ritmo, janela, leitura, site, semInternet, backup, servidor, limpa} from '../coletor/regras.mjs';
import {igual, codigos, privado} from '../coletor/rede.mjs';
import {confere} from '../coletor/config.mjs';
const MIN = 60e3, H = 60*MIN, T = Date.parse('2026-12-26T14:00:00Z');

test('espera você: Needs you e agente parado entram; Waiting, adiado e trabalhando não', () => {
  const item = (number,status,mais={}) => ({number,status,title:'Item '+number,owner:{name:'Assistente'},chat:{id:'c'+number},updatedAt:T-number*MIN,...mais});
  const wt = [{repo:'Bots',displayName:'Suporte',agents:[
    {paneKey:'a',orcaSessionId:'c1',state:'blocked',stateStartedAt:T,activity:{title:'x'},lastAssistantMessage:'Mesmo chat do item 1?'},
    {paneKey:'b',orcaSessionId:'z',state:'waiting',stateStartedAt:T-9*MIN,activity:{title:'Deploy'},lastAssistantMessage:'Tudo pronto. **Posso publicar?** Aguardo.'},
    {paneKey:'d',orcaSessionId:'w',state:'working',stateStartedAt:T,activity:{},lastAssistantMessage:'Vou continuar?'}]}];
  const r = quemEspera([item(1,'needs_you',{question:{eventId:'e1',text:'Qual cor?'},eventos:[{id:'e1',at:T-20*MIN}]}), item(2,'waiting'), item(3,'needs_you',{snoozedUntil:T+H}), item(4,'in_progress')], agentes(wt,T), T);
  assert.deepEqual(r.map(x => [x.id,x.pergunta]), [['item1','Qual cor?'],['b','Posso publicar?']]);
  assert.deepEqual(quemEspera([item(2,'waiting')],[],T), []);
});

test('ritmo: só avisa com base suficiente e antes do reset', () => {
  const dur = 5*H, reset = T+3*H; // 2h de janela
  assert.equal(ritmo({usado:80,reset,dur},T).fim, T+30*MIN);
  assert.deepEqual(ritmo({usado:30,reset,dur},T), {});
  assert.deepEqual(ritmo({usado:90,reset:T+5*H-10*MIN,dur},T), {pouco:true}); // 10 min de janela
  assert.deepEqual(ritmo({usado:3,reset,dur},T), {pouco:true});
  assert.equal(janela(20,T-1,dur,T-MIN,T), null); // a janela já virou
  assert.equal(janela(undefined,reset,dur,T,T), null);
});

test('sem leitura: dado vencido some e fica a hora', () => {
  assert.deepEqual(leitura({dado:7,lida:T-H,validade:MIN},T), {ok:false,lida:T-H,dado:null});
  assert.deepEqual(leitura({dado:7,lida:T,validade:MIN},T), {ok:true,lida:T,dado:7});
  assert.deepEqual(leitura({validade:MIN},T), {ok:false,lida:null,dado:null});
});

test('site: fora só na segunda falha, contando da primeira; volta na hora; 401 não é "no ar"', () => {
  let s = site(undefined,{status:200,ms:90},T); assert.equal(s.estado,'ok');
  s = site(s,{erro:true},T+MIN); assert.equal(s.estado,'ok');
  s = site(s,{status:502,ms:9},T+2*MIN); assert.deepEqual([s.estado,s.desde],['fora',T+MIN]);
  s = site(s,{erro:true},T+9*MIN); assert.equal(s.desde,T+MIN);
  s = site(s,{status:307,ms:90},T+10*MIN); assert.deepEqual([s.estado,s.desde],['ok',T+10*MIN]);
  assert.equal(site(undefined,{status:401,ms:9},T).estado,'senha');
});

test('todos os sites falham: servidor fora do ar se a internet responde, sem leitura se não', async () => {
  const caiu = [{erro:true},{erro:true}], nunca = () => assert.fail('visita desnecessária');
  for (const rs of [caiu, caiu.slice(1)]) { // vale também com um projeto só
    assert.equal(await semInternet(rs, async () => ({erro:true})), true);
    assert.equal(await semInternet(rs, async () => ({status:301,ms:9})), false);
  }
  assert.equal(await semInternet([{erro:true},{status:200,ms:9}], nunca), false);
  const antes = {estado:'ok',desde:T-H}, uma = site(antes,caiu[0],T); assert.equal(site(uma,caiu[0],T+MIN).estado, 'fora');
});

test('backup: "concluido OK" com erro no meio não vira OK', () => {
  const l = (...t) => t.map(x => '2026-12-26T09:18:52.1Z time="x" msg="[backup] '+x+'"');
  assert.equal(backup(l('x iniciando','pg_dumpall','x concluido OK'),T).estado,'bom');
  assert.equal(backup(l('x iniciando','ERRO: retenção de 2026/10/31 falhou','x concluido OK'),T).estado,'atento');
  assert.equal(backup(l('x iniciando','AVISO: api nao esta rodando; pulando','x concluido OK'),T).estado,'atento');
  assert.equal(backup(l('x iniciando','ERRO: dump de api falhou','x concluido OK'),T).estado,'ruim');
  assert.equal(backup(l('x iniciando','x concluido com aviso'),T).estado,'atento');
  assert.equal(backup(l('x iniciando','pg_dumpall'),T).estado,'ruim');
  assert.equal(backup(l('ERRO: velho','x iniciando','x concluido OK'),T).estado,'bom');
  assert.equal(backup(l('x iniciando','x concluido OK'),T+30*H).estado,'ruim');
  assert.equal(backup([],T).estado,'ruim');
});

test('servidor: formato inesperado falha em vez de inventar número', () => {
  const s = '@cpu\n 0 0 1 1 1 1 0 0 0 0 1 1 2 1 96 0 1 0\n@mem\nMem: 1000 330 1 1 1 1\n@disco\n/dev/sda1 193G 48G 145G 25% /\n@docker\napi|running|Up 2 hours (healthy)|2026-12-26 12:21:07 +0000 UTC\nx|running|Up (unhealthy)|2026-12-26 12:21:07 +0000 UTC\n@b0\n';
  const r = servidor(s,T,[{nome:'Banco',container:'copia'}]); assert.deepEqual(r.backups.map(b => [b.nome,b.estado]),[['Banco','ruim']]); assert.deepEqual(servidor(s,T).backups,[]); assert.deepEqual([r.cpu,r.mem,r.disco,r.rodando,r.total,r.ruins],[4,33,25,1,2,['x']]);
  assert.throws(() => servidor(s.replace('330','?'),T)); assert.throws(() => servidor('',T));
});

test('limpa: tira marcação e corta em palavra', () => {
  assert.equal(limpa('**Oi** [aqui](http://x) `a`'),'Oi aqui a');
  assert.equal(limpa('uma frase bem comprida mesmo',16),'uma frase bem…');
});

test('rede: chave em tempo constante, código de uso único e só faixa privada', () => {
  assert.equal(igual('abc','abc'),true); assert.equal(igual('abd','abc'),false); assert.equal(igual(undefined,'abc'),false); assert.equal(igual('','abc'),false);
  const c = codigos(); assert.equal(c.usa(''),false); assert.equal(c.usa(undefined),false);
  const v = c.novo(); assert.equal(c.usa('outro'),false); assert.equal(c.usa(v),true); assert.equal(c.usa(v),false);
  assert.deepEqual(['192.168.0.10','172.16.1.1','172.40.1.1','8.8.8.8','169.254.1.1',null].map(privado),[true,true,false,false,false,false]);
});

test('item no formato do Orca: mostra a pergunta, guarda contexto e opções', () => {
  const modelo = JSON.parse(readFileSync(new URL('./item.json',import.meta.url),'utf8')), feita = {id:'e10', at:T-7*MIN, actor:{kind:'bot'}, data:{}};
  const [r] = quemEspera([{...modelo, eventos:[feita]}], [], T);
  assert.equal(r.pergunta, 'Quer que ele seja enviado sozinho às segundas?');
  assert.equal(r.msg, 'O relatório está pronto, com os totais conferidos. Hoje você precisa pedir o envio toda semana.');
  assert.deepEqual([r.n, r.desde, r.perguntas[0].opcoes.map(o => [o.texto,o.boa])], [1, T-7*MIN, [['Sim, enviar sozinho',true],['Não, eu peço quando quiser',false]]]);

  // Várias perguntas: conta as abertas e mostra a primeira delas.
  const d = question => ({question, replies:[]}), question = {eventId:'e9', text:'Contexto.\n\n1. Qual cor?\n\n2. Qual nome?\n\n3. Publico?', decisions:[d('Qual cor?'),d('Qual nome?'),d('Publico?')]};
  const com = (...datas) => { const [x] = quemEspera([{...modelo, question, eventos:datas.map(data => ({actor:{kind:'owner'}, data:{answers:'e9',...data}}))}], [], T); return [x.pergunta,x.n,x.msg]; };
  assert.deepEqual(com(), ['Qual cor?',3,'Contexto.']);
  assert.deepEqual(com({text:'Qual cor? → Azul'}), ['Qual nome?',2,'Contexto.']);
  assert.deepEqual(com({text:'Qual nome? → Aurora'},{text:'verde'}), ['Publico?',1,'Contexto.']);
  assert.deepEqual(com({decisions:[{},null,{}]}), ['Qual nome?',1,'Contexto.']);
  assert.deepEqual(com({answers:'e1',text:'Qual cor? → Azul'}), ['Qual cor?',3,'Contexto.']);

  // Sem pergunta nenhuma, vale o contexto.
  assert.equal(quemEspera([{...modelo, question:{eventId:'e9',text:'Falta liberar o acesso.'}}],[],T)[0].pergunta, 'Falta liberar o acesso.');
});

test('conversa de bot: título em destaque, bot como apoio; link ou arquivo não é título', () => {
  assert.equal(conversa({title:'loja nova: página inicial'}), 'loja nova: página inicial');
  assert.equal(conversa({title:'https://github.com/x/y oq é isso?',lastAsked:'z'}), 'oq é isso?');
  assert.equal(conversa({title:'@"C:\\pasta\\imagem…',lastAsked:'revisa o contrato'}), 'revisa o contrato');
  assert.equal(conversa({title:'[file: voz.ogg (audio/ogg),…',lastAsked:'──── From: x'}), undefined);
  const a = (orcaSessionId) => ({paneKey:orcaSessionId,orcaSessionId,state:'done',stateStartedAt:T,activity:{},conversationName:'Assistente',lastAssistantMessage:'Feito.'});
  const r = agentes([{repo:'Bots',displayName:'Assistente',agents:[a('1'),a('2'),a('3'),a('4')]}], T, {1:'revisa o contrato',2:conversa({title:'Home',home:true}),3:conversa({title:'https://x.y/z'})});
  assert.deepEqual(r.map(x => [x.projeto,x.tarefa]), [['revisa o contrato','Assistente'],['Assistente','conversa principal'],['Assistente','Feito.'],['Assistente','Feito.']]);
});

test('programa só aparece quando pesa', () => assert.deepEqual([pesa('cpu',0),pesa('cpu',9.9),pesa('video',10),pesa('mem',3)], [false,false,true,true]));

test('configuração: exemplo e vazio valem; o que vai para o comando remoto só aceita nome', () => {
  assert.equal(confere(JSON.parse(readFileSync(new URL('../config.exemplo.json',import.meta.url),'utf8'))).projetos.length, 2);
  assert.deepEqual(confere({}), {nome:'Painel do tablet',porta:4817,projetos:[],ssh:null});
  const p = (mais) => ({projetos:[{nome:'Loja',prod:{url:'https://example.com/'},...mais}]});
  for (const ruim of [[],null,{porta:'4817'},{porta:80},{nome:''},p({prod:{url:'http://example.com/'}}),p({prod:undefined}),p({prod:{url:'https://example.com/',container:'x; reboot'}}),
    {projetos:[...p().projetos,...p().projetos]},{ssh:{destino:'-oProxyCommand=x'}},{ssh:{}},{ssh:{destino:'leitor@servidor',backups:[{nome:'Banco',container:'$(x)'}]}}]) assert.throws(() => confere(ruim), JSON.stringify(ruim));
  assert.deepEqual(confere({ssh:{destino:'leitor@servidor'}}).ssh, {destino:'leitor@servidor',backups:[]});
});

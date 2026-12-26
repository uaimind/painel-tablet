// Estados no formato que o servidor manda. Tudo inventado; os tamanhos imitam os maiores que o coletor deixa passar.
const P = [['Site institucional',1,1],['Portal',1,1],['Loja virtual',1,1],['App novo',0,1],['Blog',1,1],['Agenda online',1,1],['Catálogo',1,1],['Chamados',1],['Galeria de fotos',1],['Estoque',1],['Pagamentos, API',1],['Pagamentos, app',1],
  ['Cursos',1],['Currículos',1],['Eventos da cidade',1],['Relatórios',1],['Cofre',1],['Cofre API',1],['Assistente',1],['Tarefas',1],['Legendas',1],['Frota API',1],['Frota, financeiro',1],['Frota, tela',1],['Painel interno',1]].map(([nome,prod,hml]) => ({nome,prod,hml}));
const MIN = 60e3, H = 60*MIN, D = 24*H, T = new Date(2026,11,24,14,5).getTime();
const f = (dado,ha=MIN) => ({ok:dado!==null, lida:T-ha, dado});
const ag = (id,projeto,tarefa,estado,ha,msg='Terminei a parte combinada e estou conferindo os testes antes de seguir.') => ({id,projeto,tarefa,estado,desde:T-ha*MIN,msg});
const LONGA = 'Copiei os cadastros para o formato novo, conferi os totais das duas fontes e tudo bate, menos três clientes com o mesmo documento. '.repeat(4).slice(0,499)+'…';
const agentes = [ag('a1','importador-de-planilhas-x','Importar planilhas e conferir cada coluna da…','trabalhando',22),ag('a2','aplicativo-de-cadastros','Cadastro em etapas, anexos e validação dos ca…','trabalhando',135),
  ag('a3','loja-de-exemplo-web','Frete e pagamento prontos para o primeiro te…','trabalhando',7),ag('a4','editor-web','Revisão de acessos, consultas lentas e telas…','terminou',95),ag('a5','Suporte','Atualização publicada em homologação','terminou',400),ag('a6','biblioteca','Busca por autor e por ano de publicação','interrompido',600)];
const q = (id,onde,pergunta,ha,tarefa='Migração de clientes e conferência dos cadastros duplicados…') => ({id,onde,tarefa,pergunta,n:1,perguntas:[],desde:T-ha*MIN,msg:LONGA});
const j = (resta,reset,mais) => ({resta,reset:T+reset*MIN,...mais});
const amb = (estado='ok',ha=9*D,ms=180) => ({estado,desde:T-ha,ms,deploy:T-19*D-5*H});
const sites = (muda={},certs=[],lista=P) => f({certs, projetos:lista.map(p => ({nome:p.nome, prod:p.prod ? muda[p.nome]?.prod ?? amb(/Painel interno|tela/.test(p.nome) ? 'senha' : 'ok') : null, hml:p.hml ? muda[p.nome]?.hml ?? amb() : null}))});
const servidor = (mais={}) => f({cpu:4,mem:33,disco:25,rodando:47,total:47,ruins:[],backups:[{nome:'Banco de dados',estado:'atento',em:T-7*H-47*MIN,nota:'Cópia feita, mas a limpeza das antigas falhou'},{nome:'Arquivos',estado:'bom',em:T-22*H,nota:''}],...mais});
const base = {versao:'x', agora:T, espera:{ok:true,lida:T,dado:[]}, agentes:f(agentes), claude:f({curta:j(64,235),semana:j(58,5000)}), codex:f({curta:j(81,150),semana:j(97,8000,{pouco:true})}),
  agenda:f({nome:'Reunião de alinhamento com a equipe do projeto e o cliente…',em:T+55*MIN,fim:T+2*H}), maquina:f({cpu:34,mem:61,video:12,pior:'cpu',culpado:'Editor de vídeo',uso:'10% da CPU'}), sites:sites(), servidor:servidor()};
const opcoes = [{texto:'Juntar os dois e manter o histórico completo do cadastro mais antigo',detalhe:'O outro cadastro fica arquivado e pode ser recuperado por trinta dias',boa:true},{texto:'Manter separados'},{texto:'<img src=x onerror=alert(1)> Decidir depois'}];
const cheio = [q('e1','aplicativo-de-cadastros','<img src=x onerror=alert(1)> Dois cadastros têm o mesmo documento: junto os dois ou mantenho separados até…',190),q('e2','importador-de-planilhas-x','Os totais de novembro diferem em R$ 40 entre as duas fontes de dados. Qual delas vale para o relatório?',61),
  q('e3','Assistente','Posso apagar a coluna antiga?',14),q('e4','loja-de-exemplo-web','Crio uma chave nova ou você já tem outra guardada para o ambiente de teste?',3),q('e5','Suporte','Publico?',2),q('e6','Suporte','Sigo?',1)];
Object.assign(cheio[0],{n:3, perguntas:[1,2,3].map(i => ({texto:`Pergunta ${i}: dois cadastros têm o mesmo documento, junto os dois ou mantenho separados até a conferência?`,opcoes}))});
const tudoFora = lista => sites(Object.fromEntries(lista.map(p => [p.nome,{prod:amb('fora',3*MIN,null),hml:amb('fora',3*MIN,null)}])),[],lista);
export default {
  normal:{...base, espera:{ok:true,lida:T,dado:cheio.slice(1,3)}},
  calmo:{...base, agentes:f([{...ag('k1','Viagem: roteiro de cinco dias e lista de malas…','Assistente','trabalhando',0),bot:'Assistente'},{...ag('k2','Assistente','conversa principal','terminou',9),bot:'Assistente'},...agentes]), maquina:f({cpu:6,mem:54,video:0,pior:'cpu',culpado:null,uso:'0,0% da CPU'}), agenda:f({}), sites:sites({'App novo':{hml:amb('fora',130*MIN)}})},
  fogo:{...base, espera:{ok:false,lida:T-9*MIN,dado:cheio}, agentes:f([...agentes.slice(0,3).map((a,i) => ({...a,id:'e'+(i+1),estado:'parado',msg:LONGA})),...Array.from({length:6},(_,i) => ag('b'+i,'importador-de-planilhas-x','Importar planilhas e conferir cada coluna da…','trabalhando',500))]),
    claude:f({curta:j(6,180,{fim:T+31*MIN}),semana:j(9,5000,{fim:T+2*D})}), codex:f({curta:j(22,150,{fim:T+70*MIN}),semana:null}), maquina:f({cpu:97,mem:91,video:88,pior:'cpu',culpado:'Editor de vídeo',uso:'71% da CPU'}),
    sites:sites({'Frota, financeiro':{prod:amb('fora',24*MIN,null)},'Pagamentos, API':{prod:amb('lento',17*MIN,4800)},'Eventos da cidade':{prod:amb('sem',18*MIN,null)},'Agenda online':{hml:amb('fora',130*MIN,null)}},[['Frota, financeiro',5],['Cofre API',-1]]),
    servidor:servidor({cpu:94,mem:88,disco:91,rodando:45,ruins:['agenda-online-api-homolog','pagamentos-monitor'],backups:[{nome:'Banco de dados',estado:'atento',em:T-7*H-47*MIN,nota:'Cópia feita, mas a limpeza das antigas falhou'},{nome:'Arquivos',estado:'ruim',em:T-31*H,nota:'Mais de um dia sem cópia'}]})},
  sem:{versao:'x', agora:T, espera:{ok:false,lida:T-26*H,dado:[]}, ...Object.fromEntries(['agentes','claude','codex','agenda','maquina','sites','servidor'].map((n,i) => [n,f(null,(i+1)*5*H)]))},
  semvps:{...base, sites:null, servidor:null},
  semssh:{...base, sites:sites(), servidor:null},
  queda:{...base, sites:tudoFora(P), servidor:f(null,9*MIN)},
  quedapoucos:{...base, sites:tudoFora(P.slice(0,4)), servidor:null}, // 4: o máximo que ainda usa uma faixa por projeto
  parcial:{...base, sites:f(null,9*MIN), codex:f(null,40*MIN), espera:{ok:true,lida:T,dado:[cheio[3]]}, agentes:f([])}
};

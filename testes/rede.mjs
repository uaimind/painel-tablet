// Com o painel ligado, confere a porta do Wi-Fi a partir deste PC e, com o tablet no cabo, a partir dele: node testes/rede.mjs
import https from 'node:https';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {segredos, meuIp} from '../coletor/rede.mjs';
import {CONFIG} from '../coletor/config.mjs';
const {chave, pino} = segredos(), ip = await meuIp(), LOCAL = CONFIG.porta, REDE = LOCAL+1, H = `${ip}:${REDE}`, bom = 'Bearer '+chave; let falhas = 0;
const vale = (nome, ok) => { if (!ok) falhas++; console.log((ok ? 'ok    ' : 'FALHA ')+nome); };
const pede = (caminho, headers = {}, method = 'GET', lib = https) => new Promise(ok => { const q = lib.request({host:ip,port:REDE,path:caminho,method,headers:{host:H,...headers},rejectUnauthorized:false,agent:false,timeout:5000}, r => {
  const digital = r.socket.getPeerCertificate?.().fingerprint256?.replace(/:/g,'').toLowerCase(); let c = ''; r.on('data',d => c += d).on('end',() => ok({s:r.statusCode,c,digital})); }); q.on('error',() => ok({s:0,c:''})); q.on('timeout',() => q.destroy()); q.end(); });
const certa = await pede('/estado',{authorization:bom});
vale('com a chave certa, responde', certa.s === 200 && 'espera' in JSON.parse(certa.c)); vale('o certificado é o fixado', certa.digital === pino);
for (const c of ['/','/estado','/painel.js','/parear','/nada']) { const r = await pede(c); vale('sem chave '+c+': 401 e nenhum dado', r.s === 401 && r.c === ''); }
vale('chave errada: 401', (await pede('/estado',{authorization:'Bearer '+'0'.repeat(64)})).s === 401);
vale('chave na URL não vale', (await pede('/estado?chave='+chave)).s === 401);
vale('Host trocado: 403', (await pede('/estado',{authorization:bom,host:'mau.com'})).s === 403);
vale('POST: 405', (await pede('/estado',{authorization:bom},'POST')).s === 405);
vale('parear não existe na rede', (await pede('/parear',{authorization:bom,'x-codigo':'x'})).s === 404);
vale('HTTP aberto não funciona', (await pede('/estado',{authorization:bom},'GET',http)).s !== 200);
const s = execFileSync('netstat',['-ano','-p','TCP'],{encoding:'latin1',windowsHide:true}).split('\n').filter(l => new RegExp(`:(${LOCAL}|${REDE})\\s+0\\.0\\.0\\.0:0`).test(l)).map(l => l.trim().split(/\s+/)[1]).sort();
vale('só escuta em '+s.join(' e '), s.join() === [`127.0.0.1:${LOCAL}`,H].sort().join());
try { const r = execFileSync('adb',['-d','shell',`echo | nc -w 3 ${ip} ${REDE} >/dev/null 2>&1; echo $?`],{encoding:'utf8',windowsHide:true}).trim(); vale('o tablet alcança a porta pelo Wi-Fi', r === '0'); }
catch { console.log('pulado: o tablet não está no cabo'); }
console.log(falhas ? falhas+' falha(s)' : 'Tudo certo'); process.exit(falhas ? 1 : 0);

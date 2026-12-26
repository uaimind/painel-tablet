// Acesso pelo Wi-Fi de casa: certificado próprio e chave, guardados na pasta de dados. Nascem na primeira vez, um par por PC.
import {createHash, randomBytes, timingSafeEqual} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import dgram from 'node:dgram';
import {PASTA} from './config.mjs';

const sha = x => createHash('sha256').update(x).digest();
export const igual = (a, b) => timingSafeEqual(sha(String(a ?? '')), sha(b)); // tempo constante, com qualquer tamanho

export function segredos(cofre = PASTA) {
  const f = n => join(cofre,n); mkdirSync(cofre,{recursive:true});
  for (const n of ['chave-rede.txt','senha-rede.txt']) if (!existsSync(f(n))) writeFileSync(f(n), randomBytes(32).toString('hex'), {mode:0o600});
  if (!existsSync(f('rede.p12')) || !existsSync(f('rede.crt'))) {
    const kt = process.env.JAVA_HOME ? join(process.env.JAVA_HOME,'bin/keytool') : 'keytool', base = ['-keystore',f('rede.p12'),'-storetype','PKCS12','-storepass:file',f('senha-rede.txt'),'-alias','rede'], op = {stdio:'ignore',windowsHide:true};
    if (!existsSync(f('rede.p12'))) execFileSync(kt,['-genkeypair',...base,'-keyalg','EC','-groupname','secp256r1','-sigalg','SHA256withECDSA','-validity','10950','-dname','CN=Painel do tablet'],op);
    execFileSync(kt,['-exportcert',...base,'-file',f('rede.crt')],op);
  }
  return {chave:readFileSync(f('chave-rede.txt'),'utf8'), pfx:readFileSync(f('rede.p12')), passphrase:readFileSync(f('senha-rede.txt'),'utf8'), pino:sha(readFileSync(f('rede.crt'))).toString('hex')};
}

export const privado = ip => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip ?? '');
// Endereço da placa que leva à internet. O connect de UDP só escolhe a rota: nenhum pacote sai.
export const meuIp = () => new Promise(ok => { const s = dgram.createSocket('udp4'), fim = ip => { s.close(); ok(privado(ip) ? ip : null); };
  s.on('error', () => fim(null)); s.connect(53,'1.1.1.1',() => fim(s.address().address)); });

// Código do pareamento: vale uma vez, por 30 s, e só chega ao app pelo adb.
export function codigos() { let c = null;
  return {novo(){ c = {v:randomBytes(24).toString('hex'), ate:Date.now()+30e3}; return c.v; },
    usa(v){ const ok = !!c && Date.now() < c.ate && igual(v,c.v); if (ok) c = null; return ok; }}; }

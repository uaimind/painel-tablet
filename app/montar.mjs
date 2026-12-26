// Monta e assina o app com o SDK e o JDK do PC, sem Gradle: node app/montar.mjs [--instalar]
import {execFileSync} from 'node:child_process';
import {copyFileSync, cpSync, existsSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {CONFIG, LOGO, PASTA} from '../coletor/config.mjs';
const aqui = fileURLToPath(new URL('.', import.meta.url)), sai = join(aqui,'saida'), SDK = process.env.ANDROID_HOME || join(process.env.LOCALAPPDATA,'Android/Sdk');
const BT = join(SDK,'build-tools/36.0.0'), JAR = join(SDK,'platforms/android-36/android.jar');
const jdk = n => process.env.JAVA_HOME ? join(process.env.JAVA_HOME,'bin',n) : n; // sem JAVA_HOME, vale o do PATH
for (const [f,falta] of [[BT,'build-tools;36.0.0'],[JAR,'platforms;android-36']]) if (!existsSync(f)) { console.error(`Falta "${falta}" no Android SDK em ${SDK}`); process.exit(1); }
try { execFileSync(jdk('javac'),['-version'],{stdio:'ignore',windowsHide:true}); } catch { console.error('O javac do JDK 17 não foi encontrado. Instale o JDK e abra um PowerShell novo.'); process.exit(1); }
const roda = (c,...a) => execFileSync(c,a,{stdio:['ignore','inherit','inherit'],windowsHide:true});
const java = (jar,classe,...a) => roda(jdk('java'),'-cp',join(BT,'lib',jar),classe,...a);

// A chave nasce aqui, na pasta de dados, fora do repositório. Sem ela, uma versão nova não instala por cima da atual.
const chave = join(PASTA,'assinatura.p12'), senha = join(PASTA,'senha.txt');
if (!existsSync(chave)) { mkdirSync(PASTA,{recursive:true}); if (!existsSync(senha)) writeFileSync(senha,randomBytes(24).toString('hex'));
  roda(jdk('keytool'),'-genkeypair','-keystore',chave,'-storetype','PKCS12','-storepass:file',senha,'-alias','painel','-keyalg','RSA','-keysize','3072','-validity','10950','-dname','CN=Painel do tablet'); }

rmSync(sai,{recursive:true,force:true}); for (const p of ['classes','dex','java']) mkdirSync(join(sai,p),{recursive:true});
// Nome e logo vêm da configuração; o resto dos recursos é fixo.
const res = join(sai,'res'), texto = CONFIG.nome.replace(/["'\\@?]/g,'\\$&').replace(/&/g,'&amp;').replace(/</g,'&lt;');
cpSync(join(aqui,'res'),res,{recursive:true}); mkdirSync(join(res,'drawable-nodpi')); copyFileSync(LOGO,join(res,'drawable-nodpi/logo.png'));
writeFileSync(join(res,'values/nome.xml'),`<?xml version="1.0" encoding="utf-8"?><resources><string name="nome">${texto}</string></resources>`);
roda(join(BT,'aapt2'),'compile','--dir',res,'-o',join(sai,'res.zip'));
roda(join(BT,'aapt2'),'link','-I',JAR,'--manifest',join(aqui,'AndroidManifest.xml'),'--min-sdk-version','31','--target-sdk-version','35', // a partir da 36, tela grande ignora o "só deitado"
  '--version-code',String(Math.floor(Date.now()/6e4)),'--version-name','1.0','--java',join(sai,'java'),'-o',join(sai,'base.apk'),join(sai,'res.zip'));
roda(jdk('javac'),'-encoding','UTF-8','-source','17','-target','17','-Xlint:-options','-classpath',JAR,'-d',join(sai,'classes'),...['Painel','Parear','Caminho'].map(n => join(aqui,'src',n+'.java')),join(sai,'java/painel/tablet/R.java'));
roda(jdk('jar'),'cf',join(sai,'classes.jar'),'-C',join(sai,'classes'),'.');
java('d8.jar','com.android.tools.r8.D8','--release','--min-api','31','--lib',JAR,'--output',join(sai,'dex'),join(sai,'classes.jar'));
roda(jdk('jar'),'uMf',join(sai,'base.apk'),'-C',join(sai,'dex'),'classes.dex');
roda(join(BT,'zipalign'),'-f','4',join(sai,'base.apk'),join(sai,'painel.apk'));
java('apksigner.jar','com.android.apksigner.ApkSignerTool','sign','--ks',chave,'--ks-pass','file:'+senha,'--ks-key-alias','painel',join(sai,'painel.apk'));
java('apksigner.jar','com.android.apksigner.ApkSignerTool','verify',join(sai,'painel.apk'));
console.log('Pronto: '+join(sai,'painel.apk'));
if (process.argv.includes('--instalar')) roda('adb','install','-r',join(sai,'painel.apk'));

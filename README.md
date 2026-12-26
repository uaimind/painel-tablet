# Painel do tablet

![Painel com dados fictícios: duas perguntas esperando resposta, agentes, saldo do Claude e do Codex e projetos no ar](docs/painel.png)

Um tablet Android ao lado do PC mostra quem espera você no Orca, o que os agentes fazem, quanto resta do Claude e do Codex, a agenda, o uso do PC e se os seus projetos estão no ar. Ele só lê: não responde nem altera nada.

O PC roda um servidor pequeno em Node, sem nada para instalar com `npm`. O tablet abre um app que você mesmo monta.

# Guia: do zero ao tablet

Os comandos são para o **PowerShell** do Windows, um bloco por passo. Depois de instalar qualquer programa, **abra um PowerShell novo**: a janela antiga não enxerga o que acabou de entrar.

## 1. O que precisa estar no PC

Windows 10 ou 11, 64 bits. Pule o que você já tem: o comando "Conferir" diz.

| Programa | Versão | Para quê | Instalar | Conferir | Página oficial |
|---|---|---|---|---|---|
| Git | qualquer atual | baixar e atualizar | `winget install -e --id Git.Git` | `git --version` | [git-scm.com](https://git-scm.com/downloads/win) |
| Node | 24 ou mais nova | servidor do painel | `winget install -e --id OpenJS.NodeJS.LTS` | `node --version` | [nodejs.org](https://nodejs.org/pt/download) |
| JDK | 17 | montar o app e criar o certificado do Wi-Fi | `winget install -e --id Microsoft.OpenJDK.17` | `javac -version` | [Microsoft OpenJDK](https://learn.microsoft.com/pt-br/java/openjdk/download) |
| Platform-tools | qualquer atual | falar com o tablet pelo cabo (`adb`) | `winget install -e --id Google.PlatformTools` | `adb version` | [Android](https://developer.android.com/tools/releases/platform-tools) |
| Android CLI | qualquer atual | baixar o SDK do Android, logo abaixo | `winget install -e --id Google.AndroidCLI` | `android --version` | [Android](https://developer.android.com/tools/agents/android-cli) |

Cada "Conferir" responde com um número de versão. "Não é reconhecido" quer dizer que falta instalar ou abrir um PowerShell novo.

### SDK do Android

Para montar o app faltam dois pacotes do SDK. Se perguntar pela licença, leia e aceite.

```powershell
android sdk install --sdk="$env:LOCALAPPDATA\Android\Sdk" platforms/android-36 build-tools/36.0.0
```

Conferir:

```powershell
Test-Path "$env:LOCALAPPDATA\Android\Sdk\platforms\android-36\android.jar"
Test-Path "$env:LOCALAPPDATA\Android\Sdk\build-tools\36.0.0\aapt2.exe"
```

Esperado: `True` duas vezes. Quem usa o Android Studio pode marcar "Android SDK Platform 36" e "Build-Tools 36.0.0" no SDK Manager dele. Se o seu SDK fica em outra pasta, aponte `ANDROID_HOME` para ela.

### Orca

O Orca precisa estar **aberto**. Confira se o comando responde e se há saldo do Claude ou do Codex para ler:

```powershell
$orca = "$env:LOCALAPPDATA\Programs\orca\resources\bin\orca.exe"
& $orca --version
$saldo = (& $orca account list --json | Out-String | ConvertFrom-Json).result.rateLimits
"Claude: $($saldo.claude.status)"
"Codex: $($saldo.codex.status)"
```

Esperado: a versão e `ok` em pelo menos uma das duas linhas. **Ter só Claude ou só Codex funciona**: o outro aparece como "Sem leitura". Se nenhum der `ok`, entre na sua conta do Claude ou do Codex e use-a uma vez no Orca. A agenda é a do Google ligada ao Orca e também é opcional.

## 2. Baixar

```powershell
cd $HOME
git clone https://github.com/uaimind/painel-tablet.git
cd painel-tablet
```

Esperado: a pasta `painel-tablet`, com `ligar.cmd` dentro. Todos os próximos comandos partem dela.

**Sem Git:** na página do repositório, clique em **Code**, **Download ZIP**, extraia e entre na pasta que tem o `ligar.cmd`. Depois libere os arquivos, porque o Windows bloqueia o que vem da internet:

```powershell
Get-ChildItem -Recurse | Unblock-File
```

## 3. Configurar

Sua configuração, sua logo e as chaves ficam em `%USERPROFILE%\.painel-do-tablet`, **fora** da pasta do projeto. Assim, atualizar não apaga nada e nada seu vai para o Git.

```powershell
$dados = "$env:USERPROFILE\.painel-do-tablet"
New-Item -ItemType Directory -Force $dados | Out-Null
Copy-Item .\config.exemplo.json "$dados\config.json"
notepad "$dados\config.json"
```

Esperado: o Bloco de Notas abre o exemplo, que já funciona como está. Troque os projetos pelos seus e salve:

```json
{
  "nome": "Painel do tablet",
  "porta": 4817,
  "projetos": [
    {
      "nome": "Loja",
      "prod": {"url": "https://loja.example.com/health", "container": "loja-web"},
      "hml": {"url": "https://homolog.loja.example.com/health"}
    }
  ],
  "ssh": null
}
```

| Campo | O que é |
|---|---|
| `nome` | Nome do app no tablet e título da página. Até 40 letras. |
| `porta` | Porta no PC. O Wi-Fi usa a seguinte: 4817 e 4818. Só mude se estiver ocupada. |
| `projetos` | Um item por projeto. Lista vazia, `[]`, esconde a aba VPS. |
| `projetos[].nome` | Como aparece na tela, sem repetir. |
| `prod`, `hml` | Produção e homologação. Basta um. |
| `url` | Endereço `https://` visitado uma vez por minuto. Prefira a rota de health; sem ela, use a página inicial. |
| `container` | Opcional e só com SSH: nome do container Docker, para mostrar a data do deploy. |
| `ssh` | `null` deixa desligado. Veja [Servidor por SSH](#servidor-por-ssh-opcional). |

No JSON, a vírgula separa os itens e não vai depois do último.

**Logo (opcional).** Salve um PNG de fundo transparente, de até 1 MB, como `logo.png` na mesma pasta. Ela aparece sobre fundo escuro; o ideal é algo perto de 480 x 294. Sem esse arquivo, fica a logo neutra. O ícone do app é outro arquivo, `app\res\drawable\simbolo.xml`.

```powershell
explorer "$env:USERPROFILE\.painel-do-tablet"
```

## 4. Ligar e ver no navegador

Ainda sem tablet:

```powershell
.\ligar.cmd
Start-Sleep 5
Start-Process "http://127.0.0.1:4817/"
```

Esperado: uma janela minimizada chamada "Painel do tablet" e o painel no navegador. Os dados chegam em segundos; o saldo e os projetos podem levar até um minuto. Se você mudou a `porta`, troque também no endereço.

Se o Windows perguntar sobre o Node no firewall, permita em **redes privadas**: é o que libera o Wi-Fi do passo 6.

- **Desligar:** feche a janela "Painel do tablet". Se só o Node cair, ela religa sozinha.
- **Mudou a configuração ou a logo?** Feche a janela e rode `.\ligar.cmd` de novo.

## 5. Tablet

Precisa de Android 12 ou mais novo e de um cabo USB **de dados**.

**1. Ative as opções do desenvolvedor.** Em Configurações, Sobre o tablet, Informações do software, toque 7 vezes em **Número de compilação** (o caminho varia com a marca). O aviso de que você virou desenvolvedor só quer dizer que um menu novo apareceu.

**2. Ligue a Depuração USB** em Configurações, Opções do desenvolvedor. O Android avisa que ela serve para desenvolvimento: ela permite que um PC **autorizado** instale apps e dê comandos. Autorize só o seu. Em Samsung, se a opção estiver cinza, desligue antes o **Bloqueador automático**, em Segurança e privacidade.

**3. Ligue o cabo e autorize.** O tablet pergunta "Permitir depuração USB?" e mostra a impressão digital da chave deste PC. Marque "Sempre permitir neste computador" e toque em Permitir. Depois:

```powershell
adb devices
```

Esperado: uma linha terminada em `device`. Deixe só o tablet ligado, sem celular nem emulador.

**4. Monte e instale o app:**

```powershell
node app\montar.mjs --instalar
```

Esperado: `Pronto: ...painel.apk` e, no fim, `Success`. Na primeira vez, a assinatura do app é criada na sua pasta de dados. O aviso do `keytool` sobre gerar um par de chaves é isso. Se o Play Protect perguntar, é porque o app não veio da loja: foi você quem o montou.

**5. Pronto.** Com o painel ligado, em até 30 segundos o app abre sozinho em tela cheia. É nesse momento, pelo cabo, que o tablet aprende quem é o seu PC. Se não abrir, tire e ponha o cabo.

Enquanto o app está na frente, a tela não apaga. Para ver as barras do Android, deslize a partir da borda.

## 6. Wi-Fi, início automático, atualizar e remover

### Wi-Fi

Depois da primeira vez no cabo, o app passa sozinho para o Wi-Fi quando o cabo sai. PC e tablet precisam estar na **mesma rede**. Tire o cabo e espere uns 15 segundos.

Não funcionou? Veja se a rede do PC está como privada:

```powershell
Get-NetConnectionProfile | Select-Object Name, NetworkCategory
```

Se aparecer `Public` e a rede for de confiança, mude em Configurações, Rede e Internet, propriedades da rede. Depois libere a porta em um PowerShell **como administrador**. A regra vale só para este Node, em redes privadas e para aparelhos da mesma rede:

```powershell
New-NetFirewallRule -DisplayName "Painel do tablet" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 4818 -RemoteAddress LocalSubnet -Profile Private -Program (node -p process.execPath)
```

Esperado: um resumo da regra com `Enabled : True`. Se mudou a `porta`, use ela mais um.

### Ligar com o Windows

```powershell
$atalho = (New-Object -ComObject WScript.Shell).CreateShortcut("$([Environment]::GetFolderPath('Startup'))\Painel do tablet.lnk")
$atalho.TargetPath = (Resolve-Path .\ligar.cmd).ProviderPath
$atalho.WindowStyle = 7
$atalho.Save()
```

Esperado: nenhuma mensagem. No próximo login o painel sobe minimizado. Se mudar a pasta do projeto de lugar, rode de novo.

### Atualizar

Feche a janela "Painel do tablet" e, com o tablet no cabo:

```powershell
git pull
node app\montar.mjs --instalar
.\ligar.cmd
```

A configuração, a logo e as chaves continuam onde estavam. Sem Git, baixe o ZIP de novo e troque a pasta. Se trocar `nome` ou `logo.png`, monte e instale o app outra vez.

**Guarde uma cópia de `assinatura.p12` e `senha.txt`**, da pasta de dados. Sem eles, uma versão nova não instala por cima da atual.

### Remover tudo

Feche a janela "Painel do tablet". Com o tablet ainda no cabo:

```powershell
adb uninstall painel.tablet
Remove-Item "$([Environment]::GetFolderPath('Startup'))\Painel do tablet.lnk" -ErrorAction SilentlyContinue
```

O próximo bloco apaga também a configuração e as chaves. Não tem volta:

```powershell
Remove-Item -Recurse "$env:USERPROFILE\.painel-do-tablet"
```

Se criou a regra do firewall, em um PowerShell como administrador:

```powershell
Remove-NetFirewallRule -DisplayName "Painel do tablet"
```

**No tablet:** em Opções do desenvolvedor, toque em **Revogar autorizações de depuração USB**, desligue a **Depuração USB** e depois as próprias opções do desenvolvedor. Se desligou o Bloqueador automático, religue.

Por fim, apague a pasta do projeto. Os programas do passo 1 saem com `winget uninstall -e --id` e o mesmo nome usado para instalar.

## 7. Deu errado?

Para ver as mensagens do painel, feche a janela minimizada e rode `node coletor\servidor.mjs` no PowerShell. `Ctrl+C` encerra.

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| "não é reconhecido como nome de cmdlet" | Programa ausente ou PowerShell aberto antes da instalação | Abra outro PowerShell; se continuar, repita o passo 1 |
| `ligar.cmd` abre e some; o endereço não responde | A porta está com outro programa | Troque `porta` no `config.json` e ligue de novo |
| A janela para em "Configuração com erro" | JSON inválido ou campo errado | A linha de baixo diz qual. Corrija, feche a janela e ligue de novo |
| "Falta ... no Android SDK" ou "O javac ... não foi encontrado" | SDK em outra pasta ou JDK ausente | Repita as conferências do passo 1 |
| `adb devices` mostra `unauthorized` | O PC não foi autorizado | Desbloqueie o tablet e aceite a pergunta. Se ela não vier, revogue as autorizações e religue o cabo |
| `adb devices` vem vazio | Cabo só de carga, depuração desligada ou driver ausente | Troque o cabo, confira a depuração e, se preciso, instale o [driver do fabricante](https://developer.android.com/studio/run/oem-usb) |
| "more than one device/emulator" | Há outro aparelho ligado | Deixe só o tablet |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | O app instalado tem outra assinatura | Recupere `assinatura.p12` e `senha.txt`, ou rode `adb uninstall painel.tablet` e instale de novo |
| "Sem leitura do Orca" | Orca fechado, ou mudou numa atualização | Abra o Orca e repita a conferência do passo 1 |
| "Sem leitura" só no Claude, no Codex ou na agenda | Conta não ligada | Normal para quem não usa. Senão, entre na conta |
| Projetos em "Sem leitura" | PC sem internet | Volta sozinho |
| "Sem conexão com o PC" só no Wi-Fi | Firewall, rede pública, rede que isola aparelhos ou tablet nunca ligado pelo cabo | Refaça a parte do Wi-Fi, no passo 6. Rede de visitantes ou de empresa costuma isolar: use o cabo |

Para conferir o Wi-Fi com o painel ligado, rode `node testes\rede.mjs`. Com o tablet no cabo, ele testa também a partir do tablet.

# Referência

## O que cada parte lê

| Parte | De onde | A cada |
|---|---|---|
| Agentes | `orca worktree ps` | 5 s |
| Espera você | `orca bot list`, `bot chats`, `bot item list` e `bot item show`: itens "Needs you" e agentes parados com pergunta. "Waiting" não acende | 10 s |
| Claude e Codex | `orca account list`; se faltar, a própria CLI, sem gastar mensagem | 2 min |
| Agenda | `orca calendar list`, próximos 7 dias | 5 min |
| Este PC | Node e um PowerShell que fica aberto | 10 s |
| Projetos e certificados | uma visita por `url` do `config.json` | 1 min |
| Servidor e backup | um comando fixo por SSH, só leitura e só se você ligar | 5 min |

- Fonte que falha mostra **Sem leitura** e a hora da última. As outras continuam.
- O número em laranja conta perguntas sem resposta. Tocar mostra o contexto e as opções; a resposta é no computador.
- Com mais de 4 projetos com problema, cada um vira uma linha curta, para caber na tela.
- "Fora do ar" e "lento" (mais de 2 s) só valem na segunda leitura seguida. 401 e 403 aparecem como "pede senha".
- Se todos os projetos falharem juntos, uma visita a `1.1.1.1` diz se o problema é a sua internet ou o servidor.
- O aviso de ritmo do saldo só aparece depois de 5% da janela e 5% de uso.

## Servidor por SSH (opcional)

Mostra CPU, memória, disco, containers, data do deploy e backup de **um** servidor Linux com Docker. Só funciona com pelo menos um projeto configurado.

```json
"ssh": {
  "destino": "leitor@servidor.example.com",
  "backups": [{"nome": "Banco de dados", "container": "backup"}]
}
```

`destino` também pode ser um apelido do seu `~/.ssh/config`. Antes de ligar, este comando precisa listar os containers sem pedir senha nem confirmação:

```powershell
ssh leitor@servidor.example.com docker ps
```

Use uma chave só para isso. Lembre que, no servidor, quem usa o Docker tem na prática poder de administrador.

`backups` é opcional e lê o log de containers. As linhas precisam conter `[backup]`, com `iniciando` no começo da rodada e `concluido OK` no fim. `ERRO`, `AVISO` ou `FALHA` no meio aparecem como problema. Outro formato aparece como falha: nesse caso, tire `backups`.

## Segurança

- **Cabo:** `127.0.0.1`, porta 4817, HTTP só dentro do próprio aparelho.
- **Wi-Fi:** porta 4818, só no IP da rede local e só HTTPS. Sem a chave, tudo responde 401. O app só aceita o certificado do seu PC.
- Certificado, chave e assinatura nascem no seu PC na primeira vez. Nada disso vem no repositório, e o APK pronto também não: ele levaria a assinatura de outra pessoa.
- As duas portas só leem e não têm rota que dispare comando.
- Para trocar a chave do Wi-Fi, apague `chave-rede.txt` da pasta de dados, ligue o painel e conecte o cabo.

## Limites conhecidos

- **Dados do Orca que podem mudar sem aviso.** Os comandos aparecem na ajuda do Orca, mas o formato do `--json` não é documentado nela. Os mais frágeis: `rateLimits` em `account list`; `question`, `decisions` e os eventos de `bot item`; `lastAsked` e `home` em `bot chats`; `state` e `activity` em `worktree ps`; e o repositório de nome `Bots`, que separa conversas de bot. Testado no Orca 1.4.323.
- **Reservas do saldo também podem mudar:** o pedido `get_usage` do Claude Code não está na documentação consultada, e o `app-server` do Codex é marcado como experimental.
- Sem o Orca, só funcionam o uso do PC, os projetos, o servidor por SSH e o saldo lido direto das CLIs.
- Testado em um Galaxy Tab S10 FE Wi-Fi (SM-X520), só deitado. Outras telas foram simuladas, de 1200 x 700 a 1536 x 960.
- O tablet procura o PC na mesma faixa de endereços (/24). Uma rede dividida de outro jeito pode exigir o cabo quando o IP do PC mudar.
- Se o PC dorme, o painel para. Ele não substitui um monitor externo.
- Um painel por tablet: no aparelho, a porta 4817 é fixa.

## Mexer no código

`coletor\` lê as fontes e serve a página, `painel\` é a página e `app\` é o app Android, sem Gradle. Os testes usam só dados inventados; o segundo precisa do Chrome, ou de outro navegador compatível indicado em `CHROME`, e o último, do painel ligado.

```powershell
node --test testes\regras.test.mjs
node testes\conferir.mjs
node testes\rede.mjs
```

Para uma segunda cópia sem tocar na sua, use outra pasta de dados com outra `porta` no `config.json` dela:

```powershell
$env:PAINEL_DADOS = "$env:TEMP\painel-teste"
```

## Licença e mudanças

- **Código:** licença [MIT](LICENSE). Pode usar, copiar e mudar, mantendo o aviso de licença.
- **Fontes:** Montserrat e Open Sans, embutidas em `painel\painel.css`, seguem a SIL Open Font License 1.1. Os textos são [este](fontes/OFL-Montserrat.txt), da Montserrat, e [este](fontes/OFL-OpenSans.txt), da Open Sans.
- **Quer mudar algo?** Faça um fork e altere a sua cópia. Este repositório é mantido só pelo dono.

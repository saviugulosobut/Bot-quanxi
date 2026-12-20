<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:02f6363548131e83bbb7b468b74ab6f188fef458bb239119cf75b1a52ec2771c -->

# QUANXI BOT

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3343ef961ee0ec9c12bee3b681ed7ccaac692b79cfdb0cbd1037dd24f2de84eb -->

Bot em português para grupos de WhatsApp, inspirado em Quanxi, de *Chainsaw Man*. São 20 menus, seis imagens fornecidas para as artes, economia e RPG fictícios, jogos, moderação, lembretes, pesquisa e utilidades.

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:498f0999e0e5e43b5044744a286185162325e572840c315f69e04a8c0a274e41 -->

## Instalação e conexão

1. Instale Node.js 24 ou superior, npm e FFmpeg com FFprobe, libwebp e libx264.
2. Execute `npm ci` e copie `.env.example` para `.env` se ainda não existir.
3. Em `.env`, configure `OWNER_NUMBER` e `BOT_NUMBER` com código do país e DDD, só dígitos. `BOT_NUMBER` é o número da conta que será vinculada.
4. Execute `npm start`. No WhatsApp dessa conta, abra **Aparelhos conectados → Conectar aparelho → Conectar com número de telefone** e digite o código exibido no terminal. Não compartilhe o código.
5. Após a mensagem de conexão, teste `!menu` em uma conversa de teste.

O Baileys conecta sem navegador e usa um protocolo não oficial. Uma sessão antiga do Chromium exige novo pareamento. O banco `data/quanxi.sqlite` continua no mesmo lugar, e a nova sessão usa `data/whatsapp-session/`. Guarde `data/` em um local privado e use uma instância por `DATA_DIR`.

## Termux no Android

Instale o [Termux oficial](https://github.com/termux/termux-app#installation). Para instalação nova:

```sh
pkg update
pkg install git nodejs ffmpeg nano
git clone https://github.com/saviugulosobut/Bot-quanxi.git
cd Bot-quanxi
npm ci
cp .env.example .env
nano .env
```

Se já clonou o projeto, pare o bot com **Ctrl+C**, entre na pasta, rode `git pull --ff-only` e `npm ci`. Edite o `.env` existente com `nano .env` e preencha `BOT_NUMBER`. Depois, use `npm start` e digite o código no WhatsApp do mesmo celular. As variáveis `CHROME_PATH` e `CHROME_NO_SANDBOX` deixaram de ser usadas. Não apague `data/`.

<!-- coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated-section:v1:c4e2c31c5c520fcc753dae1bbeb4def7359bf8d8562571b1b282c93338a7383c -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e05d7678cc99b2c5eafbf32f3669c11755b96e1be79aedd54b1fdc0a05055400 -->

### Busca sem chave no Termux

Para instalar o yt-dlp em um ambiente separado:

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:1d1c0a6e24e38865f18b135973faa98388a5f2456d95638e64e859731f1314b3 -->

```sh
pkg install python python-ensurepip-wheels
python -m venv "$HOME/.local/share/quanxi-ytdlp"
"$HOME/.local/share/quanxi-ytdlp/bin/pip" install --upgrade yt-dlp
```

<!-- coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated-section:v1:3f3e1c2dcf4433ea230f5a8f6226211d28148d8b033ffbfe02a195c6240ecbf3 -->
<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

No `.env` do bot, adicione `YT_DLP_PATH=` seguido do caminho completo exibido por `echo "$HOME/.local/share/quanxi-ytdlp/bin/yt-dlp"`. Reinicie o bot. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:59f57de0941dd52767280a8b537ad7d0265303657bb097ed314e0ed13c0c0217 -->

A pesquisa usa até três resultados, tem prazo de 25 segundos e depende da disponibilidade do YouTube; alguns vídeos podem exigir conta. Sem chave de API, `!ytinfo` procura o ID entre os resultados públicos e pode não encontrar vídeos não listados. O yt-dlp não é usado para baixar arquivos neste projeto.

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c38e649bb0a27c65bf16cf97fc3cc3f664dba375a8cd3e4776f04003b1cc8b21 -->

## Menus e comandos

Use `menu` ou `!menu`, e `menujogos` ou `!menujogos`. Comandos sem prefixo podem ser desativados pelo admin com `!semprefixo off`. Para conversar, configure `GEMINI_API_KEY` no `.env`, reinicie o bot e envie algo como “Quanxi, me explica o que é inflação”.

No grupo, “Quanxi, fecha o grupo” deixa só os admins falarem; “Quanxi, abre o grupo” libera todos. As ordens passam pelas permissões de `!mute` e `!unmute`. Veja [configuração e exemplos](docs/TRIBUNAL_IA.md#falar-com-a-quanxi).

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:4d330f53aa16e56651e1a4d969e56a9d0b2cc2803ebcf17c5fd456eb7089b86c -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:0c35234dcd43a7d288ca3e7c211a37132dbc48cef270b1c1258cfe94cc00a94b -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:715b2c0ceb7df47ae810f13509cb23f0051ab1c3d164bcdbb4d0096c1800b888 -->

Use `!menu`, `!menucompleto` e `!ajuda comando`. O prefixo inicial é `!`, e os comandos aceitam maiúsculas e minúsculas. O arquivo `src/core/menus.json` liga as categorias do documento aos comandos. `npm run preview` abre o mesmo catálogo em `http://localhost:4173/`, com as artes e sem usar uma conta de WhatsApp. A prévia permite alternar os títulos entre português e inglês. A ajuda inclui exemplos de sintaxe; códigos de salas, IDs e links de demonstração são ilustrativos. Para comandos desconhecidos, o bot sugere nomes parecidos e pode reconhecer erros em categorias e palavras das descrições; as opções dependem do catálogo disponível. Em telas pequenas, abra Categorias para escolher outro menu.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

| Menus | Exemplos |
| --- | --- |
| `!menufig`, `!menuyt`, `!menupesquisa`, `!menudown` | `!sticker`, `!figpack`, `!toimg`, `!togif`, `!ytinfo`, `!play`, `!pesquisa`, `!clima` |
| `!menuadmin`, `!menugrupo`, `!menudono` | `!antilink`, `!antiflood`, `!antispamgrupo`, `!kick`, `!enquete`, `!comunicados`, `!setprefix`, `!backup`, `!restore` |
| `!menuamor`, `!menudiv`, `!menuzoeira`, `!menumedidores` | `!casar`, `!aceitar`, `!recusar`, `!ship`, `!compatibilidade`, `!medir forca`, `!ficha` |
| `!menujogos`, `!menueco`, `!menurpg`, `!menuvip` | `!velha`, `!memoria`, `!forca`, `!responder quiz`, `!comprar pocao`, `!equipar lamina`, `!missao`, `!chefe`, `!viptema` |
| `!menuutil`, `!menunet`, `!menuferr`, `!menutexto`, `!menuoutros` | `!remind 10m Ler`, `!dns`, `!whois`, `!calculadora`, `!json`, `!qrcode`, `!figlet`, `!privacidade` |

Use `!medidores pagina 1` para percorrer todos os medidores. Os menus longos são enviados em páginas e suas artes são enviadas separadamente.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:4235e46cbb8de77823bab0dd31220aecfb69d0112a7a23a7d16abc2b44bb8ad7 -->

O sistema de casamento é fictício e exige aceitação do destinatário. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:17d667e24487ef05232c3536bb91162a80a5c258b82e66c89e9de9af2112b316 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:015ca799edd1f650ab64bc9bf881c30487e443d22a39e330304fb40da062a42d -->

`!pedidos` lista seus pedidos de casamento, amizade e rivalidade ainda válidos no grupo, inclusive os enviados, e convites de guilda recebidos, para conferir o estado antes de repetir uma ação. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c04b776517b202e1292a8e47d4f0f33070996626f438903a8815662e24c29015 -->

Um convite de guilda recebido pode ser recusado com `!recusarcla`. O líder consulta os convites ativos da sua guilda com `!convitescla` e pode retirar um com `!retirarconvitecla @pessoa`; a mensagem de convite anterior continua no WhatsApp.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 --> Identidades de proprietários e participantes indisponíveis são ocultadas. Para retirar um convite enviado, use `!retirarpedido casamento`, `!retirarpedido amizade` ou `!retirarpedido rivalidade`; quando houver mais de um do mesmo tipo, marque o destinatário. Um aviso já enviado ainda pode ter sido recebido.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 --> O SQLite protege os identificadores conhecidos do bot contra inserções e atualizações de propostas ou casamentos. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:72ac71fb81d35beecbf568165920b57d88267c5c42e893f1ecb0585cdcca7e5b -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:520f7c7d5fb3c845c290cfd7ff99ca8182a6ff0f2f455e391b0ffa0e46843924 -->

Boas-vindas e despedidas ignoram eventos repetidos com o mesmo identificador durante dois minutos por conexão, mantendo até 5.000 identificadores em memória. Eventos sem identificador continuam sendo processados.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6ebde7fa31d64472b1004b5f1f9ca7dc160dc88cb4aaa831c1504dff23f796f1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a436f13b57313bd8bb7f4f24c8891b3477f07eaece449be64315e4dca0257748 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:9fa0fc7b62c784036e190001d2d293a14121b344d33525c5ecb22fa26fd547a1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6f53347a1b1080a6d3f7a444559fa269251cec4f586d14952dc8abe66509396f -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5b5bb38cf900604757e3775c7f880d235f7be48545103621596e30869fc81dc5 -->

A moderação revalida as permissões antes de confirmar ações críticas. Consultas LID de remetentes e listas têm prazo de 1,5 segundo incluindo espera, com até quatro chamadas ativas e 1.024 em fila por cliente; se falharem, a identidade não é considerada verificada. A identidade do próprio bot recebe até dez segundos na inicialização. A consulta de conversa tem prazo de cinco segundos incluindo a espera, com até oito chamadas ativas e 1.024 em fila por cliente. Se não puder verificar a conversa, o bot não executa o comando; com moderação ativa, não apaga nem encaminha a mensagem para comandos. Consultas presas retêm suas vagas até terminarem ou a conexão ser substituída.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 --> Quando um filtro de grupo está ativo, eventos com o mesmo identificador são ignorados por até dois minutos em memória, para evitar contagens ou remoções repetidas; a proteção é reiniciada com o processo e limitada aos 5.000 identificadores mais recentes.

<!-- /coderabbit-ai-generated:v1 --> Só grupos que ativaram `!comunicados on` recebem `!broadcast`. Após confirmação do proprietário principal, o bot percorre os inscritos com intervalo entre envios e revalida cada inscrição. Uma falha individual é contada; um envio sem resultado em 15 segundos interrompe a distribuição, sem repetição automática. O retorno indica solicitações concluídas, não comprova leitura ou entrega final.

## Integrações opcionais

| Variável | Recurso |
| --- | --- |
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b028930b3f6949c0a80b76d833e5e178312be95272b26a074a2dbfef0e607829 -->

| `YOUTUBE_API_KEY` | API oficial de pesquisa, detalhes e playlists. Sem chave, `!play`, `!ytsearch` e `!ytinfo` usam o yt-dlp instalado; `!playlist` continua exigindo a chave. `!ytmp3` e `!ytmp4` oferecem o link oficial. |
| `YT_DLP_PATH` | Caminho opcional do executável yt-dlp; se não for definido, o bot procura `yt-dlp` no PATH. A busca não usa cookies nem configurações locais do yt-dlp. |

<!-- /coderabbit-ai-generated:v1 -->
| `GOOGLE_SEARCH_KEY`, `GOOGLE_SEARCH_CX`, `REDDIT_ACCESS_TOKEN` | Pesquisa Google para contas com acesso à API e pesquisa autenticada no Reddit. |
| `LIBRETRANSLATE_URL`, `LIBRETRANSLATE_KEY` | Instância confiável do LibreTranslate. O bot chama `POST /translate` com JSON. |
| `AUTHORIZED_MEDIA_ENDPOINT`, `AUTHORIZED_MEDIA_KEY` | Envia `POST` JSON `{platform, url}` se o comando incluir `autorizado`. O provedor deve validar direitos, acesso e redirecionamentos e devolver PDF, PNG, JPEG, MP3 ou MP4 de até 8 MB com tipo correspondente. |
| `SCREENSHOT_ENDPOINT`, `SCREENSHOT_KEY` | Provedor de captura recebe `POST` JSON `{url}` e devolve PNG de até 3 MB. Deve bloquear acesso a endereços privados, inclusive via redirecionamento. |
| `OCR_ENDPOINT`, `REMOVEBG_ENDPOINT`, `IMAGE_API_KEY` | Recebem `POST` com os bytes e o tipo da imagem. OCR devolve JSON `{text}`; remoção de fundo devolve PNG. |

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5f889c246dbd8f1b98180a17180756b22fd7812257a10c29c981687cf03bfb1e -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d43c93ba9c75cf4611c5ab3900ce6ea3e3ca06856b09ee6cb8e0a945916d489a -->

As chaves dos serviços de mídia e captura vão no cabeçalho `Authorization: Bearer`. Configure apenas provedores confiáveis. Sem provedor, os comandos indicam indisponibilidade ou oferecem o link oficial. Nos downloads autorizados, use somente o link e a palavra `autorizado`; texto adicional é recusado. Se o envio ao WhatsApp não for confirmado, o bot informa que o resultado é desconhecido; confira a conversa antes de repetir. Após 15 segundos sem resposta, ele solicita reconexão e não reenvia o arquivo. Até dois envios autorizados ainda pendentes por cliente podem ocupar vagas; novas tentativas são recusadas até que algum termine ou uma nova conexão seja criada.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 --> <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b4d5c773b2d3e4aec5205d4103974b104de72daa1a4b1c30c18ea70afc432c66 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:4186b3b95b5760205437a732a2c55e1e19a4e72ddd1cb7887e07e932d868d200 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:eb5860849729b75435344b0b34665e320013da1f1707e233a4d421cece22f883 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:364764fcf4dea560bce8731b9907fb0a3748e8147f017f5a953a6760dc10bcaa -->

As pesquisas limitam as respostas a 2 MB e não seguem redirecionamentos; se uma fonte falhar, `!pesquisa` ainda mostra as demais disponíveis. Para filmes, quando o catálogo da Apple não encontra resultados e a Wikipédia está indisponível, o bot informa a falha da fonte alternativa. Pesquisas e consultas de rede compartilham quatro vagas ativas e até dezesseis em espera; quando a fila está cheia, o bot pede uma nova tentativa. Resultados do YouTube limitam títulos e quantidade de itens, verificam IDs e usam somente miniaturas HTTPS de i.ytimg.com. Listas acima de 1024 caracteres são enviadas como texto, sem miniatura. Dados RDAP são limitados antes da resposta. O encurtador verifica a sintaxe do endereço devolvido pelo provedor, sem visitar o destino.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 --> As pesquisas sem chave usam fontes públicas como Wikipédia, Crossref, Open-Meteo, AniList, TVmaze, IANA e Stack Exchange. Definições em inglês usam Dictionary API e, se necessário, Datamuse (com dados de Wiktionary e WordNet). Resultados extensos são abreviados e links inválidos não são apresentados como fontes.

## Arquitetura, armazenamento e recuperação

- `src/commands`: comandos por domínio; `src/core`: registro, permissões, moderação, reconexão e logs.
- `src/database` e `src/systems`: SQLite, transações, jogos, economia, RPG, mídia e lembretes.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7654eebb483fed53f21bc978543278deb1022571f0ec3efd442c2438006ce3d7 -->

- `assets/quanxi`: imagens fornecidas localmente; `preview`: catálogo de leitura para testar os menus.

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:78bcceba80192bec1d7fed0ebd54a02f64abce6843787bb31b52a6cbaef1161b -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:55bdff123f0fa29290d3a17654a6fc06a48f2db7dec5267ade78c2916a974f1b -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ccf6209e5234283bc9559d36bb378439afdfa30ad3fb6bbd03af5651c1478266 -->

- A conversão de quadros de figurinhas animadas usa uma thread separada. Downloads de mídia são lidos como fluxo e têm limite de 8 MB e prazo de 45 segundos. Ao expirar, a conexão é reiniciada para liberar uma leitura presa. Na parada, tarefas ainda na fila não são iniciadas; se comandos já iniciados ou backups demorarem mais de cinco segundos, o fechamento do banco é adiado até terminarem. A formatação de JavaScript e CSS também usa uma thread separada: uma tarefa ativa, até quatro em espera e prazo de cinco segundos por tarefa.

<!-- coderabbit-ai-generated-section:v1:d31eba0c15d5345cb2cb80714d459a4d47e1f11f37fda66c0a3aa2589b3159b2 -->
<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
- `data/logs`: logs estruturados com rotação. QR só no terminal; logs administrativos guardam nomes dos comandos, sem argumentos.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6864660b01e240a94b3fc7654882f183f0cbf0b6cd6bf1afb1540eb626be5a77 -->

- No privado, o proprietário principal pode usar `!limparhistorico comandos 90` ou `!limparhistorico moderacao 90` e confirmar para excluir registros anteriores ao prazo escolhido (30 a 3650 dias). A exclusão ocorre em lotes e não altera backups existentes. Uma contagem limitada a cinco comandos por pessoa permanece para preservar o progresso de conquista; registros apagados antes desta melhoria não podem ser reconstruídos.

<!-- /coderabbit-ai-generated:v1 -->
- `!listvip [página]` lista VIPs ao proprietário em conversa privada. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8094400e19de22aeb100665351737e775aa08dcdff5df80da2c35104fea7ca3e -->

`!historicogrupo` distingue tentativas de avisos efetivamente alterados; registros anteriores não indicam se a operação foi concluída. Para filtros, o histórico registra a solicitação de exclusão, pois a biblioteca pode apagá-la apenas no aparelho do bot e não confirma a exclusão para todos.

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e1076aa9fca5a67aa3a8a061e6f5381e291a5a9e722b07e8a7e614e4ef9a8921 -->

- Relatos enviados com `!reportar` ficam no banco e os proprietários os consultam no privado com `!relatos [página]`. Cada autor pode usar `!meusrelatos [página]` e `!apagarrelato ID` no privado para consultar ou apagar os próprios relatos do banco atual. A exclusão não altera backups anteriores nem a mensagem original no WhatsApp. IDs novos não são reutilizados após exclusão no banco atual; restaurar um backup antigo também restaura sua sequência.

<!-- /coderabbit-ai-generated:v1 --> O banco fica em `data/quanxi.sqlite`; cópias em `data/backups`. `!backup` é manual, e o processo agenda backups a cada 24 horas. A cópia é criada em uma área temporária privada e publicada por renomeação após concluir; ao encerrar, o bot solicita o cancelamento de backups ativos antes de fechar o banco. Use `!restore` para listar, `!restore arquivo` e `!confirmar` para agendar a recuperação. Depois que o processo encerrar, execute `npm start`. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d2b03ba442c8e414c22dcc767187c63dfa209b537496e4b3034a2a849f4aff17 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:454f3c76fdfd19d92da12a20677a7f8482ff9f1316588ff42f4cd883ee3aab6e -->

Antes de substituir o banco, o bot valida a integridade, o esquema, as proteções de identidade e comportamentos do extrato, das conquistas e da temporada numa cópia temporária; ele preserva uma cópia do estado anterior. A verificação exige as chaves primárias ou índices únicos equivalentes e preserva a geração automática de identificadores nas tabelas que precisam dela. Backups sem essas garantias são recusados antes de substituir o banco.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 --> Se o backup for recusado, o banco atual permanece intacto e o marcador `restore-pending` permanece em `DATA_DIR`: para cancelar a restauração, remova apenas esse marcador e reinicie, depois escolha um backup compatível. A atualização direta migra armaduras antigas presentes no inventário; quem já executou a versão intermediária e não vê o colete equipado pode usar `!equipar armadura`.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c57ee7eaf83a5d93d1c466f260aebd0391c890cab50697897dbfd1a2b6f6caed -->

## Novidades de jogo e grupo

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7a6212d0a530add85d8f290aaf7ce344b6fd913094b8e0805e944dc49897a39e -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d2ae3f26f84d2f87ad69ee1fa8843b5d40282cc041ced822a37bea5e5b94635c -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:bd6df1c8e495dabdd581ba0a06b18a180f5c9bc7818b77dbbf2156410c1d8ced -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:cc62d51e39d9cd98ad5f72c61bea05115508f26387fe405a2d8521bb07c1c4bf -->

- Configurações de prefixo, idioma, filtros, eventos e comunicados recusam argumentos extras; consulte a ajuda para a sintaxe de cada opção. Advertências, remoções, promoções e operações de dono sobre pessoas exigem uma única menção. `!confirmar` e `!cancelar` exigem o comando sem texto adicional. A seleção de backup, reinício, desligamento e configurações globais também recusam argumentos extras. Se já houver confirmação ativa, uma entrada inválida avisa que ela continua pendente; use `!cancelar` para descartá-la.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:fa2e8b3290057faa4a0b19c5833f9280787f2daad8671db5a5fb829b8b3a0581 -->

- Para `!doarcla`, `!sacarcla`, `!expedicao` e `!turno`, use apenas os argumentos mostrados na ajuda; argumentos extras são recusados antes de alterar cofre ou partida. Convites e transferência de liderança exigem uma única menção. `!daily`, `!weekly`, `!work`, `!presentequanxi` e `!coletarfestival` também exigem o comando sem texto adicional antes de creditar ou iniciar intervalos.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:fb1d71bf6f232ddf57a27735753502a4cf2843699910ed486f77d6243cb0db8e -->

- Depósitos, saques, compras, vendas, apostas, presentes e compras ou cancelamentos no mercado recusam argumentos extras. `!transferir @pessoa valor` exige uma única menção e dois termos; uma marcação representada por várias palavras será recusada. Presente e roubo exigem uma única menção.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d1dec72d5f4f573decc55c0aecc371bdaf913dbc98bf72068bfa4d3f57b7be58 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:9208bedabe5fddb762630a0c15d6602ed5ac90b0d45aa54b8e5cb6c384350250 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:cdf0c2ccbb7b5b3d6076854b3a2eadf8c55d90bbeb72df9fd256ca36f0128c10 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:93a067165af81269b5d2e7e52ea1c515d681da781a8c4ce584f4662fd9ab6ee0 -->

- `!mercado`, `!anunciar`, `!leiloar`, `!lance` e `!comprarmercado`: itens e lances ficam em custódia até venda, cancelamento ou vencimento. O processo liquida anúncios vencidos na inicialização e a cada minuto. `!patrimonio` distingue carteira, banco, investimento e lances reservados; `!rankmoney` inclui esses valores no total, sem identificar outras pessoas. Lances em custódia não estão disponíveis para gastar enquanto aguardam liquidação ou devolução. No privado, `!custodiamercado [página]` lista seus anúncios e lances ainda em custódia de todos os grupos, sem identificar outras pessoas ou grupos; operações vencidas permanecem visíveis até a liquidação. No privado, `!extrato [página]` mostra até 100 alterações de carteira e banco registradas desde a ativação, sem identificar a origem de cada alteração; movimentos entre carteira e banco aparecem em duas linhas. `!limparextrato` apaga somente seus registros do banco atual, sem alterar saldos, backups anteriores ou mensagens no WhatsApp. `!meuprogresso`, disponível somente no privado, reúne os próprios saldos, pontos, ficha e conquistas. A contagem de comandos reflete apenas registros ainda existentes e é exibida até 10000+.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:46a2235f6736382894ebd566320f97470401591e9828748676f2736926e58cae -->

- `!criarcla`, `!convidarcla`, `!aceitarcla` e `!expedicao`: guilda por grupo, cofre e combate de equipe. Escolha `!expedicao cisterna`, `!expedicao jardim`, `!expedicao estacao` ou `!expedicao arquivo` e consulte `!historicoexpedicao`. <!-- coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b64fcc59af44b7bfa51a374702c702e947636eba9f78491c8a02e6d8b86cc5c5 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:37204f2c36a99ab42c72e7352fbae5773dcceb30311746c1ec7f90a17e65b956 -->

Prêmios de expedição têm intervalo pessoal de 24 horas. `!expedicao arquivo` abre o Arquivo do Eclipse: ao proteger, a equipe prepara +6 de dano para o próximo ataque; o bônus não acumula e sobrevive a cura, passagem de turno e reinício. A vitória concede 70 lâminas fictícias e 45 XP a cada inscrito. `!expedicaoatual` recupera a equipe, o bônus e o próximo turno; após dois minutos parado, o líder pode usar `!passarexpedicao`.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
- `!verdade`, `!desafio` e `!confissao` sorteiam perguntas ou desafios voluntários, com 24 opções por categoria. O bot não coleta nem registra as respostas; em grupo, uma resposta enviada à conversa é pública.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:930a3679b9dd71fcb7aa6bbb27adf7d683335ac3e79024f836a42c9c9c4e0024 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:29359baa5a47ec0e65c1822fc3c77fce0048b309dd79d5abfd5f55bd159a4f67 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:9034378a71d8e2a1a8ed244fadae3e0b1b57d795a3bd9ffb2c79dedc042015f8 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5b3e725acdaaa71dff03dfa0b28696d8b9092926a67a501aeb2a4d2a7cb72870 -->

- `!historias` lista quatro aventuras. `!historia` inicia O sino que esqueceu seu nome, `!historia farol` inicia A carta que chegou amanhã, `!historia mapa` inicia O mapa das janelas apagadas e `!historia radio` inicia A rádio que esperava a chuva. As três primeiras têm oito finais cada; a rádio tem dezesseis. Escolha 1 ou 2 para avançar. Para trocar uma história ativa, primeiro use `!historia sair`. A página é isolada por pessoa e conversa e expira após 30 minutos sem nova escolha. `!finalhistoria` recupera o último final por até 30 minutos ou até iniciar outra história; `!finalhistoria apagar` remove o registro desse chat. Finais vencidos podem permanecer no banco até a limpeza em novas interações; backups e mensagens anteriores não são alterados.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
- `!stopgrupo` abre Stop para 2 a 10 pessoas. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e3bad905b9802a438c2bef0fb0ebe84f64100a14c5f783635c103b6c077aa6b4 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e58c7fd065fe2093d5f11841faee9be4aa25112e7708e95ca973a5c8790ee9d6 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:40ccc2f655b67f44810c4ca8945b1fe79770d812ab5c23e0bcc5b054738f6ca5 -->

`!stoplista a|b|c|l|m|p` mostra as palavras aceitas para cada letra; cada participante responde no privado com o código da rodada, e as respostas são reveladas no resultado do grupo. `!stopatual` recupera o código e o progresso sem mostrar respostas antes do fim, ou o resultado público por até 20 minutos após o encerramento. Após dois minutos sem alterações, outra pessoa inscrita pode usar `!assumirstop`; ela pode iniciar ou finalizar após pelo menos duas respostas. Uma consulta não reinicia esse prazo. As respostas reveladas ficam no registro temporário até a limpeza da sessão; o responsável atual pode removê-lo com `!cancelarstop`, e uma nova rodada também o substitui. Backups anteriores e mensagens enviadas não são alterados.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:1940a3c7bc46cfe9bf8a40d148d52a3568d6c166982bc176d083659e33c4f4a9 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f2c33ad321c676f4b6a098d78739257233bda20d97cfb00ce8796046f80b1931 -->

- `!tribunal` abre uma rodada fictícia para 3 a 12 pessoas. Use `!entrartribunal` e `!iniciartribunal`; as falas são públicas e seguem turnos com `!falatribunal texto`, e a votação pública usa `!votartribunal 1|2`. O bot não copia as falas para seu banco. O responsável atual pode passar um turno parado após dois minutos ou finalizar após ao menos dois votos. A rodada não distribui pontos. `!tribunalatual` recupera a decisão agregada por até 20 minutos ou até outro tribunal começar; o responsável atual pode removê-la com `!fechartribunal`. O resultado final salvo não contém falas nem votos individuais. Mensagens e backups anteriores permanecem. Após dois minutos sem alterações na sala, outra pessoa inscrita pode usar `!assumirtribunal`; ela passa a poder iniciar, passar turnos e finalizar a votação após pelo menos dois votos. Consultar a sala não reinicia esse prazo.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f03140de4d23f65602bc69009aa2573e34a783e21e879724df99bfa005f041c1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:24ebafb7d733876dde47719aaed65db41f4fe30339b5b6bb8b1f991c4f1de5e8 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d3d699206610e906534c078f21b50782657efc37d3b7783039baf500f1429763 -->

- `!detetivegrupo` abre uma investigação cooperativa para 2 a 8 pessoas em dezoito casos fictícios. Entre com `!entrardetetive`, comece com `!iniciardetetive` e use `!pistadetetive` ou `!acusardetetive nome` no turno. O responsável atual pode passar um turno parado por dois minutos com `!passardetetive`; a sessão expira após 20 minutos de inatividade. <!-- coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:aae89a73a89e253db593399d26bb66ff75080610ca92a5e9d09d37c2ca02e035 -->

Só quem participou das ações pontua, no máximo uma vez por dia UTC em cada grupo. `!casoatual` recupera o desfecho por até 20 minutos ou até uma nova investigação; o responsável atual pode removê-lo com `!fechardetetive`, sem alterar pontos. Após dois minutos sem alterações na investigação, outra pessoa inscrita pode usar `!assumirdetetive` para assumir a sala. Assumir e passar um turno não contam como ações para ganhar pontos.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8660a1b073215eb9bc4f2cd6a924579a80b4778d0975bcd30006d7a70caa5165 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:92566d704cdc17ed212aedcc0e079697caf36ae176978e95ee73d75feb48bad9 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e42528a77745ba886d422481b853f6204a405652ed84149e8d681ce4dcd5ec6b -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:1e63ca8f73b3ebce5647d0e6254d94ec4dd8aa2169ba8fb9f273948b963ca607 -->

- `!forcagrupo` abre uma rodada cooperativa para 2 a 8 pessoas; use `!entrarforca`, `!iniciarforca` e `!letraforca a`. Cada pessoa que acertar ao menos uma letra ganha um ponto se a equipe descobrir a palavra; seis erros encerram sem pontos. `!forcaatual` recupera a palavra parcial ou o resultado por até 20 minutos, até outra rodada começar. O responsável atual pode passar um turno parado após dois minutos com `!passarforca` ou encerrar antes do fim com `!fecharforca`, sem pontuação. Após dois minutos sem alterações na sala, outra pessoa inscrita pode usar `!assumirforca` para assumir a responsabilidade; consultar a partida não reinicia esse prazo.

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:dafd81f96eefe86cba4d1e4654524d8cca0e527faa37f1628441eaf79495ff97 -->

- `!memoriagrupo` abre uma mesa para 2 a 8 pessoas;

<!-- /coderabbit-ai-generated:v1 --> `!entrarmemoria`, `!iniciarmemoria` e `!virarcartas 1 2` conduzem os turnos. Cada par dá um ponto somente quando a partida termina; um par mantém o turno. `!memoriaatual` recupera a mesa e o resultado, que dura até 20 minutos ou até outra rodada começar. O responsável atual pode passar um turno parado após dois minutos com `!passarmemoria` ou encerrar antes do fim com `!fecharmemoria`, sem pontuação. Após dois minutos sem alterações na mesa, outra pessoa inscrita pode usar `!assumirmemoria` para assumir a responsabilidade; consultar a mesa não reinicia esse prazo.

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:216ef339283d083929e264b66c50e08fffdf8457649e9d81195cf997b01ee0b5 -->

- `!quizgrupo` abre um quiz por turnos

<!-- /coderabbit-ai-generated:v1 --> para 2 a 8 jogadores; `!entrarquiz`, `!iniciarquiz` e `!responderquiz 1` conduzem a partida. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b9ae97979fbeed4af5931eff0b8af6024b2b81ea48a910c40a3dfb778bf5f59b -->

Use `!quizatual` para retomar a pergunta ou consultar o resultado por até 20 minutos; o responsável atual pode remover o resultado com `!fecharquiz` sem perder os pontos. Uma nova rodada substitui o resultado anterior.

<!-- /coderabbit-ai-generated:v1 --> Se um turno ficar parado por dois minutos, o responsável atual pode usar `!passarquiz`; a pergunta pulada não dá ponto. Após dois minutos sem alterações na sala, outra pessoa inscrita pode usar `!assumirquiz` para assumir o início, a passagem de turno ou o encerramento. Consultar a pergunta não reinicia esse prazo; pontuação e turno são preservados.

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:1a06161a417096b242888c91c3990b9759d574562244d6aab04b5878c5eb1d45 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b19dc0cf36355a8c14b2829e963577073ba0bfe0a4d3b30b0e89b9cd4c6f9389 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c4b17b808c97f3ff58624c83c968aee3847be94c91b8eb9e109cb42be03d7e1d -->

- `!duelo @pessoa` convida para jogo da velha; a outra pessoa aceita com `!aceitarduelo` e os turnos usam `!jogada 1` a `!jogada 9`. `!dueloatual` recupera convite, tabuleiro ou resultado por até cinco minutos sem atividade ou até um novo duelo. Os participantes podem usar `!encerrarduelo` para cancelar ou remover o resultado sem alterar pontos. Registros vencidos são removidos gradualmente quando novos duelos são abertos e podem permanecer até essa limpeza; backups e mensagens anteriores não são alterados.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e11894289d7dcd04f02ca10311684f6f3c06ae014c7b1bf4195925558212c152 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:70df32e5453bd5b7c09d39d669ba59d8e5e32fa4f20161ecac99fe8909c9ed01 -->

- `!batalhanaval` abre uma partida para duas pessoas; a outra entra com `!entrarnaval` e quem abriu inicia com `!iniciarnaval`. Cada pessoa tem três navios de uma casa sorteados em um tabuleiro 5×5. No grupo, alternam `!atacarnaval A1` e consultam os ataques com `!navalatual`; cada participante vê seus próprios navios com `!tabuleironaval código` no privado do bot. O primeiro a acertar os três navios adversários recebe três pontos. Qualquer participante pode cancelar com `!fecharnaval`, sem pontos, ou remover o resultado concluído sem alterar a pontuação. A sessão e o resultado ficam disponíveis por até 20 minutos de inatividade; uma nova rodada substitui o resultado. Os navios ficam no banco durante a partida e são retirados do estado final, mas registros vencidos podem aguardar limpeza e backups ou mensagens anteriores não são alterados. Após validar o participante, a consulta privada usa o idioma configurado no grupo; erros para códigos não validados usam o idioma padrão do privado.

- `!circuito` abre um desafio cooperativo para 2 a 8 pessoas. Entre com `!entrarcircuito` e o responsável inicia com `!iniciarcircuito`. Cada posição de 1 a 5 alterna sua luz e as duas vizinhas; as pontas também são vizinhas. Use `!acionarcircuito 1` no seu turno para apagar todas as luzes em até 20 jogadas. Os tabuleiros iniciais têm solução em até três jogadas. Ao vencer, cada pessoa que acionou ao menos uma posição recebe um ponto de jogos; derrota, passagem de turno e encerramento antecipado não dão pontos. `!circuitoatual` recupera a sala ou o resultado por até 20 minutos sem alterações. O responsável pode usar `!passarcircuito` após dois minutos de turno parado; após dois minutos sem alterações, outra pessoa inscrita pode assumir com `!assumircircuito`. `!fecharcircuito` encerra a sala ou remove o resultado sem alterar pontos. Registros expirados podem permanecer até a limpeza em novas salas; backups e mensagens anteriores permanecem.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
- `!desafiarpedra @pessoa` convida para jokenpô; a pessoa aceita com `!aceitarpedra`. Os dois enviam `!jogarpedra código pedra|papel|tesoura` no privado do bot. `!pedraatual` no grupo revela as escolhas depois das duas jogadas; vitória dá um ponto e empate não pontua. As escolhas ficam temporariamente no banco, a sessão expira após 20 minutos de inatividade e `!fecharpedra` permite encerrá-la.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:0981aa0d9c3a07039889f622113414018c330b44e617a3693d2b731b814fa918 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8b69c871c8eb95c83cc864499fc8e6f747490fab40a53ffee64ffb7d9ddaee16 -->

- Os jogos individuais expiram após 30 minutos sem atividade; `!jogoatual quiz` recupera a pergunta e renova o prazo. Sessões antigas sem prazo continuam jogáveis; perguntas de matemática iniciadas antes dessa melhoria não podem ser reconstruídas porque os números não eram salvos. `!resultadojogo quiz` consulta o resultado recente do próprio jogo neste chat; também aceita forca, adivinhar, palavra, detetive, stop, matematica, anagrama, velha e memoria. O resultado dura até 30 minutos ou até outra rodada do mesmo tipo; acrescente `apagar` para removê-lo sem alterar pontos. Registros vencidos podem permanecer até a limpeza em novos jogos; backups e mensagens anteriores não são alterados.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d4a0a9e649e6e41dbfe52a24bf3cce639dfb565d642fe745604e3c617f3157c0 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:2f24cd814d8deafef43b42e153d636d7a808a8f526abb5fc7c00133960860749 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3865092ede6497c04ad33348dfc5cbb183c3e79b50b1af2cf7d8cb5106eab574 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3097494893a5ff3d752f55fb7318ff7355d10d19ac2f5e9f667621c6b46f113b -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:99b1f4af589668cb05814e16ebd5b1a3d8997e6ef0c1e245578e6d1978550c65 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8a7544fb7f975a32a028d1073730e6b945cbed03d2549c014bf13362ca34569f -->

- `!campanha` apresenta seis regiões com progressão por nível e vitória. Cada classe tem `!talento` próprio: consulte `!classes` para os efeitos. O talento exige duas ações entre usos; `!habilidade` continua disponível como antes. As expedições aceitam `!turno curar` com uma poção do jogador. Nas missões comuns, a Sentinela do Espelho reduz em 3 o dano de `!atacar` e o Ouvinte do Subsolo reduz em 3 o dano de `!habilidade`; a outra ação e os talentos não sofrem essa redução. Use `!combate` para consultar sua luta atual, suas pistas e seus efeitos; `!fugir` encerra a luta sem prêmio nem progresso. Uma nova batalha começa com vida cheia. `!ultimocombate` consulta o próprio resultado de vitória ou derrota por até 24 horas ou até iniciar outra luta; `!ultimocombate apagar` o remove sem alterar recompensas ou experiência. Registros vencidos podem permanecer até a limpeza em novas lutas, e backups e mensagens anteriores não são alterados. A loja oferece `lanca` (+7 ataque, +1 habilidade), `catalisador` (+1 ataque, +7 habilidade) e `couraca` (+5 defesa), além da lâmina e do colete existentes. Use `!equipar item`: uma arma e uma armadura podem estar equipadas ao mesmo tempo. Vender, presentear ou anunciar a última cópia equipada remove seu bônus; devolver um anúncio não equipa o item automaticamente. A oficina oferece `!receitas` e `!forjar aurora|manto`: cada fabricação consome materiais e 150 lâminas fictícias. Os itens forjados não são vendidos diretamente pela loja; podem ser vendidos pela metade do valor nominal, presenteados ou anunciados no mercado. A fabricação da última cópia equipada remove o equipamento usado como material; a peça criada deve ser equipada manualmente.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:44187e8709547d9a2fd8ff67613d54f55136a65f9a3c9cb42a0f5aa94d9427b7 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:71f8411c0b715b8e5c51951a44793f8cbf9ef64bca3a3887b684971362738e10 -->

- A Galeria das Lanternas é uma masmorra individual de três salas, disponível a partir do nível 2. `!iniciarmasmorra` começa; `!masmorra` mostra o estado; `!masmorraacao atacar|habilidade|foco|curar` avança. Cada adversário tem uma fraqueza indicada: a ação correspondente causa três pontos extras de dano. A vida persiste entre salas, foco reduz o dano do turno e fortalece o próximo ataque, e curar consome uma poção. A vitória dá 180 lâminas fictícias e 90 XP, uma vez por pessoa e dia UTC, além de uma vitória de RPG; o XP em dobro opcional é fixado no início da expedição. Derrota ou `!sairmasmorra` encerram sem prêmio, mas poções já usadas não voltam. O combate comum pode ocorrer em paralelo com vida independente; inventário e progresso são compartilhados. Sessões e resultados duram até 30 minutos sem ação e registros vencidos podem permanecer até a limpeza em novas masmorras. Uma origem escolhida durante a masmorra atualiza os atributos dos próximos turnos, mas não restaura a vida atual; durante o combate comum, a escolha é bloqueada.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
- <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:521f5e4c369b5dfcd5be5b03af69a8871e3a6f4a266f79ef11103f68a2699732 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b5be83d1b167fb8672e6a05e8659d8f07283ae052c1042ea94290b07dcaed671 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d27012047a01f16b0b1675071887dad7cb348e492d33ac896f7c63d3508ca387 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3fc4909e031f110906541abe81db790dbe85a650cc0afd47dcb686b0b462e2e6 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b09f2286c6165ac8f7f4a29468fbc9b722803556fb0687135d8ef5cff5efbdde -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e5e6cdc9efa862262204c4dee665f7e67c8e5a2824265b236ab0105dd33e361c -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:275bf50e9a2ca81057eec7ee05d317515852c8c80e3d62ea4ec4a8d56003ea6f -->

`!bingo`, `!impostor` e `!torneio`: salas de grupo com inscrição voluntária. No bingo, após dois minutos sem alteração na sala, outra pessoa inscrita pode usar `!assumirbingo`, durante a inscrição ou a partida. Ela passa a iniciar, sortear e encerrar a sala; consultar a cartela não reinicia esse prazo. A transferência preserva cartelas, sorteios e pontos e funciona após reiniciar o bot. No impostor, após dois minutos sem alterações, outra pessoa inscrita pode usar `!assumirimpostor` para iniciar ou cancelar; os votos existentes são preservados, e cancelar antes do fim não dá pontos. O papel do impostor é consultado apenas no privado e os votos são públicos no grupo. Se a votação parar, o responsável pode usar `!finalizarimpostor` após dois minutos desde o último voto, com ao menos três votos e dois terços dos inscritos; só vencedores que votaram recebem um ponto. Empate favorece o impostor, que só pontua se tiver votado. A decisão agregada pode ser recuperada sem expor papéis ou votos individuais. `!salajogo bingo|impostor` recupera a sala e o resultado público por até 20 minutos ou até outra rodada começar; o responsável atual pode removê-lo com `!fecharjogo`. Após o fim, papéis, votos e cartelas não permanecem no estado ativo, mas backups anteriores e mensagens já enviadas não são alterados. Um registro vencido pode permanecer no banco até a próxima limpeza de sessões. `!torneioatual` mostra inscrições, tabuleiro ou campeão por até 20 minutos; `!fechartorneio` remove o resultado sem alterar pontos e um novo torneio o substitui. O registro vencido pode permanecer até a limpeza de sessões. Após dois minutos sem alterações, outra pessoa inscrita pode assumir o torneio com `!assumirtorneio`; ela passa a poder iniciar, encerrar ou usar `!passartorneio` após dois minutos sem jogada. Consultar o torneio não reinicia esse prazo. Ao passar o turno, a partida é concedida ao adversário e pode decidir o campeão e seus cinco pontos.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d933c1728f3e5599833f931ba9b9009e39544b829b8a263268aebd2c0ba04cd4 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:453c46afa95db8e2618853519c83def3143accbc2e37d832cee49fe3b504b4b9 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:2f8b8d3650315e714c8285e998d42cabafdd5bdee69bedf9286911d059bcfe88 -->

- `!contrato` apresenta um desafio de raciocínio da rotação de 14 cenas; use a data mostrada e sua escolha em `!respondercontrato AAAA-MM-DD 1|2|3`. Há uma tentativa por pessoa por dia UTC entre todas as conversas: o acerto concede 25 lâminas fictícias e o erro não altera o saldo. A data evita responder ao desafio de outro dia; consulte `!contrato` para recuperar o resultado se a resposta se perder. A data, a opção e o acerto ou erro ficam registrados no banco atual para impedir duplicação. As cenas e explicações seguem o idioma português ou inglês configurado para o grupo; nomes dos comandos continuam em português.

<!-- /coderabbit-ai-generated:v1 -->

- `!missoes`, `!conquistas`, `!titulo`, `!origem`, `!eventoxp` e `!eventos`: progresso, recompensas únicas e calendário UTC. `!mensagemauto HH:MM | texto` é opcional por grupo; falhas não são reenviadas automaticamente. A janela de cinco minutos considera o dia correto na mudança de data UTC. Se um envio automático não responder em 15 segundos, o bot solicita reconexão e não o repete, pois o resultado é desconhecido. `!conquistas` inclui Guardião das Lanternas, Navegante da Névoa e Amigo do Festival; cada recompensa é única. Para Navegante, somente vitórias navais registradas após esta atualização contam, pois o placar antigo não identifica o jogo. O marco permanente guarda apenas a pessoa, o tipo de jogo e a data da primeira vitória.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
- `!lembretes` lista seus lembretes da conversa; `!cancelarlembrete ID` remove um e `!reagendarlembrete ID 10m` agenda nova tentativa. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:cd3d9280ccd4dde718e2a486416a3e7e4f699b5c5c5c07b264bab36a58b8248f -->

Em caso de envio sem resposta por 15 segundos, o bot solicita reconexão e mostra o resultado como desconhecido, sem repetir automaticamente. Se o envio retornar sucesso mas a exclusão do registro falhar, o lembrete também fica retido quando o banco consegue gravar essa retenção.

<!-- /coderabbit-ai-generated:v1 --> O envio anterior pode ter sido entregue; cancelar ou reagendar não interrompe uma operação já iniciada.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7e713f7e6691ac36bf207583e3c554681be4c9526c3efc2a8e516a6f7a7836bf -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c2d84f3a2d0d14544db9447f2bf247dbd22cab8199b35f8e5062fa13e7feaf68 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b659fabe1cacfd9bfd6c9e443acb8dba90bc1e53ad893a6ec8e2f892b2f234a2 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:bc0f19e262f03a41e3d1984db53426a5a1f3e2ebed960482d8ac25024160f584 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c3edc2687ca24b3997c0e1bd7a0c789d550b56f1d2007dcb440649862b32c057 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:36015f2b66043d0cb59957319409d00db4515203c98e57a2834ed2c685da2780 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ebbc5d24269b426440bedb3544d61d6d4feb74a08066197178152f0034019269 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:07795aadad37d1cc7c68d15e1b71e35e0049d6ce67f488066c1b4cfb7e71cddb -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:be2ddcdb58defbbde2aedf940f0db1d74910a08878bca6468b98ec2f1e7abb7e -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:88fe13bac9faa21e9eaa770ea393485195070917e2b07a0edba5f5a9dfe58882 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7e70404f2d2c471b5f688511fa37cd7da80491a5e69c9bfc08047d40231b8ee1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d73096a83eb74e94196c59d5862912cf733eb5c1aad365b1ee33af07cc1018d8 -->

- `!configgrupo idioma en` traduz títulos, avisos do roteador, de consultas de internet e de ferramentas, parte das descrições e sintaxes do catálogo, algumas respostas de economia e lembretes, configurações e histórico do grupo, atividade, aniversários, reconhecimento, favoritos, temporadas, o festival, o calendário de eventos, a batalha naval, o torneio, o Stop em grupo e comandos de casamento, amizade, rivalidade e convites pendentes. Os nomes e palavras aceitas pelos comandos continuam em português; muitas respostas e descrições ainda não foram traduzidas. `!configgrupo idioma pt` restaura o português.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a51c95200c5708708daace2a93fc75cff6a13416e7ff6e808f2adc5c0161d7cb -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c19e70ba9799683b0a26e2f39d9185ca082e37574acd9f186ef38e5094a9fac3 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a2d8a2064593dd185fc246e0cf58199ef01e85f771dfed7c5f34b70ab1fc1e0b -->

- `!convidaramizade` e `!convidarrivalidade` criam pedidos fictícios que só viram vínculos após aceite. `!vinculos [página]` mostra seus vínculos no grupo, e `!historicosocial [página]` mostra seus aceites e encerramentos desde a instalação do recurso. O bot é protegido no banco; a listagem oculta números de proprietários e participantes que não puderam ser confirmados. Casamento, convites individuais, duelo, votação no impostor, adição de membro, interações e remoção de vínculo exigem uma única menção.

- `!ship @pessoa [@pessoa]` sorteia uma compatibilidade fictícia e escolhe uma frase conforme a faixa. A resposta não cria vínculo e não reproduz os identificadores das pessoas marcadas; está disponível em português e inglês conforme o idioma da conversa.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c73341e39bbe016257f84c578f764640d9812d063b12c84463bf025e797d6585 -->

- Administradores podem ativar `!eventoeco on` em cada grupo: a loja oferece 20% de desconto aos sábados e domingos em UTC. A venda de volta à loja permanece pela metade do preço normal. Desative com `!eventoeco off`.
- O Festival da Névoa é opcional e começa desativado. Administradores usam `!eventofestival on` ou `off`; `!festival` mostra a situação e `!coletarfestival` resgata 50 lâminas fictícias. A meta mensal UTC exige 30 pontos de jogos no grupo, pelo menos duas pessoas com pontos e três pontos pessoais nesse grupo. Cada pessoa pode resgatar uma vez por mês no total entre grupos. São usados os pontos da temporada já registrados no mês, inclusive anteriores à ativação; desligar não apaga pontos ou resgates. Não há mensagens automáticas.

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:007123daed7a25c078bca859659e0c2b4c4859800fc1cc26cde2c0ef78f77563 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3da811ae736480865e0bace806242599c8dfa05871ae553aa76bd962f7d281e2 -->

- `!aniversario DD/MM` registra voluntariamente uma data neste grupo, `!aniversario` lista as próximas datas em UTC e `!aniversario off` remove a própria data. Na data em UTC, `!presenteaniversario` concede 80 lâminas fictícias se a economia estiver ativa. Cada pessoa pode receber o presente uma vez por ano UTC, somando todos os grupos; mudar ou apagar a data não reinicia esse limite. A data é informada pela própria pessoa e 29/02 só ocorre em anos bissextos. Não há envio automático. Backups restaurados podem alterar registros de resgate.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3c874ee535fc82d2c4db424616358f9c147aca54a03e6f6537d6c32f292aeb4f -->

- `!reputacao @pessoa` oferece reconhecimento uma vez por dia UTC em cada grupo; `!favoritar comando` guarda até 20 comandos por usuário. Para adicionar ou remover favoritos e consultar uma temporada, use somente os argumentos indicados na ajuda; argumentos extras são recusados.

<!-- /coderabbit-ai-generated:v1 -->
- `!abrir caixa`, `!colecao`, `!temporada` e `!ranktemporada` oferecem recompensas fictícias e classificação mensal por grupo. O registro sazonal começa na instalação do recurso e não reconstrói pontos anteriores.
- No modo impostor, a palavra e o papel são consultados em conversa privada por um jogador inscrito, com o código da sala. O voto `!votar @pessoa` é público: a mensagem e a escolha ficam visíveis no grupo.

## Testes e limites

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b41866fff024656110e4a247d28b9193765c382f8d90432314c4ee4682281839 -->

Execute `npm test` e `npm audit --omit=dev`. Os testes cobrem registro dos menus, permissões, confirmação administrativa, casamento, economia, recuperação de dados, jogos, provedores e conversão real de mídia. Uma simulação percorre a entrada do bot, troca o cliente após desconexão e recupera uma partida no banco temporário. Autenticação, ações de administrador, envio de mídia e reconexão real ainda precisam de uma conta e um grupo de teste.

<!-- /coderabbit-ai-generated:v1 -->

- `!listonline` mostra atividade registrada: a biblioteca não fornece uma lista confiável de presença. `!update` consulta releases; a instalação fica com o operador. `!eval` só aceita consultas prontas de status e memória.
- `!antifake` é um filtro opcional por código internacional; não determina se uma conta é falsa e não expulsa ninguém. `!medir forca` resolve o conflito de nome com o jogo `!forca`.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7a7f2d6fad9264354036a169b62bd361576949cf8e13e6410b8c0dc6794540c6 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5d0b0504808d7738c3bb20490117aa5f0b9ba294be40f672b326bbf2836c0ea0 -->

- A economia não usa dinheiro real. `!roubar` é uma disputa de saldo fictício somente em grupo e aceita apenas participantes verificáveis; proprietários e o bot não podem ser alvos. Proprietários e o bot também estão protegidos contra advertências. Lembretes podem ser reenviados se o processo cair ou parar entre a entrega e o registro no banco, ou se um erro de envio for informado depois da entrega. Lembretes em grupo ocultam identificadores dos proprietários e não os mencionam. Outros usuários só são mencionados quando sua participação atual é confirmada; caso tenham saído ou a consulta falhe ou demore, o lembrete usa uma identificação genérica. As consultas de grupo de lembretes permitem até quatro chamadas ativas e compartilham o limite de identidades LID; chamadas presas mantêm a vaga até terminar ou a conexão ser substituída. Rankings, aniversários e históricos de grupo também ocultam identidades de pessoas que já saíram ou não puderam ser confirmadas. Uma mensagem automática já reivindicada não é reenviada em caso de falha ou resultado desconhecido.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->


<!-- /coderabbit-ai-generated:v1 -->
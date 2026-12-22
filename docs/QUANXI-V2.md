# Quanxi Bot V2: o que mudou e como usar

Este documento resume a evolução V2. O README principal continua valendo para o
restante do projeto.

## Requisitos

- Node.js 24 ou mais novo.
- `yt-dlp` e `ffmpeg` no PATH (ou `YT_DLP_PATH` e `FFMPEG_PATH`) para os downloads.
  Para o YouTube o yt-dlp também precisa dos solvers de desafio: instale com
  `pip install -U "yt-dlp[default]"` ou use o binário oficial. O runtime
  JavaScript usado é o Node (`YTDLP_JS_RUNTIME`).
- Opcional: `GEMINI_API_KEY` (conversa, tribunal, ferramentas) e um provedor de
  pesquisa (`SEARCH_PROVIDER`). Veja `.env.example`.

## Estrutura nova

| Pasta | Função |
| --- | --- |
| `src/identity/` | Nomes personalizados, resolução de apelidos e ferramentas do Gemini |
| `src/admin/` | Administração do grupo por linguagem natural, com confirmação |
| `src/ai/memory.js` | Memória contextual persistente (usuário e grupo) |
| `src/research/` | Pesquisa na web e leitura segura de páginas |
| `src/downloads/ytdlp.js` | Motor de downloads com yt-dlp |
| `src/archive/` | Registro diário de mensagens em arquivos |
| `src/database/migrations.js` | Migrações versionadas, backup antes de migrar |
| `src/core/instance-lock.js` | Uma única instância por pasta de dados |

## Princípio central: o Gemini interpreta, o backend decide

O modelo só escolhe ferramentas e preenche parâmetros. Quem é o remetente, se ele
é o proprietário, quem foi mencionado de verdade e quem está no grupo vem do
evento do WhatsApp, nunca do texto. Parâmetros desconhecidos são recusados, e
nenhuma ferramenta recebe o JID do remetente como parâmetro.

- **Nomes:** qualquer pessoa define o próprio nome (`!meunome` ou "quanxi, salve
  meu nome como Denji"). Só o proprietário define o nome de outras pessoas. Nomes
  reservados, homoglifos, números e mais de 3 palavras são recusados. Toda
  alteração fica em `participant_identity_audit`.
- **Administração:** banir, promover e rebaixar apenas preparam a ação. O dono
  responde `confirmar` (ou `cancelar`) em até 60 segundos; o bot relê o grupo,
  executa e só anuncia sucesso se o WhatsApp mostrar a mudança. Dono, bot e
  criador do grupo são alvos protegidos.
- **Memória:** só grava quando a pessoa pede. Não guarda senhas, documentos,
  cartões nem e-mails. `!memorias`, `!esquecer id` e `!esquecer tudo` dão
  controle total a cada pessoa.
- **Pesquisa:** sem provedor configurado a IA avisa que não pesquisa. Páginas
  só são abertas se vieram de uma busca da mesma mensagem, só em HTTPS, com
  bloqueio de endereços não públicos.
- **Downloads:** sem cookies, sem contornar login, bloqueio ou DRM. Se a
  plataforma não libera, o usuário recebe o motivo e nada é enviado.

## Registro diário de mensagens

Desligado por padrão. O proprietário liga por grupo com `!registro on`; o grupo
é avisado na hora.

- Salva texto e legendas (mídia vira `[image]` etc.) em
  `data/archive/<grupo>/<AAAA-MM-DD>.ndjson`, um objeto JSON por linha:
  `{"t":"...","from":"<jid>","type":"chat","text":"..."}`.
- Mantém `ARCHIVE_RETENTION_DAYS` dias (padrão 30), até 5 MB por dia e por grupo.
- Só o proprietário lê: `!resumodia [data]` (resumo pela IA), `!exportarregistro
  [data]` (envia um .txt ao privado dele, sem números) ou "quanxi, o que rolou
  hoje?".
- Qualquer pessoa apaga as próprias mensagens com `!esquecer tudo`. O dono apaga
  o grupo todo com `!registro apagar`.
- Mensagens apagadas ou editadas depois não são acompanhadas, e mensagens
  removidas pela moderação não são registradas.
- Registrar conversas de pessoas é tratamento de dados pessoais (LGPD). Avise o
  grupo, use só para o fim combinado e mantenha o servidor protegido.

## Menus e comandos novos

`!menuia` (IA), `!ytaudio`, `!ytvideo`, `!ytinfo`, `!ytdoctor`, `!meunome`,
`!memorias`, `!esquecer`, `!registro`, `!resumodia`, `!exportarregistro`.
Use `!ajuda comando` para a sintaxe de cada um.

## Estabilidade e segurança

- Migrações versionadas (`schema_migrations`) com backup automático antes de
  alterar o banco; se o backup falhar nada é alterado.
- `PRAGMA quick_check` ao iniciar: banco danificado impede a subida e não apaga
  nada.
- Arquivo `quanxi.lock` impede duas instâncias na mesma pasta de dados.
- Reconexão com espera crescente (10 s até 5 min). A sessão do WhatsApp nunca é
  apagada automaticamente.
- Logs sem chaves de API.

## Testes

`npm test` roda tudo (`node --test`). Para achar textos antigos com "fictício":
`node scripts/find-ficticio.js`.

## Limites conhecidos

- O progresso de download não aparece em tempo real.
- Os formatos de resposta de Brave, Tavily e SearXNG não foram testados contra
  as APIs reais.
- A IA pode se recusar a seguir um pedido por causa dos filtros do próprio
  Gemini; o bot não contorna isso.
- O registro e o silêncio da roleta não sobrevivem a edições de mensagem feitas
  depois, e o silêncio da roleta continua só em memória.

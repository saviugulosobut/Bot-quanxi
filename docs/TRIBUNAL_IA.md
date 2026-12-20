# Tribunal da Quanxi, conversa e comandos sem prefixo

Comando principal: `!tribunal crime @pessoa`, sem aspas. Exemplo: `!tribunal mandou áudio de 10 minutos às 3h @fulano`. Sem argumentos, `!tribunal` continua abrindo o tribunal fictício de 3 a 12 pessoas.

## Fluxo do tribunal

1. Qualquer participante abre o caso com `!tribunal crime @pessoa`.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:565eed5d14d8710450215614d51ea9180cc11eecd4589cac81a0b9a73d5d0381 -->

2. O réu se defende com `!tbdefesa texto` (uma vez, até 300 caracteres). `!defesa` é o medidor fictício do RPG.

<!-- /coderabbit-ai-generated:v1 -->
3. Testemunhas usam `!depor texto` (até 5, uma por pessoa, 240 caracteres).
4. O júri popular vota com `!jurar culpado|inocente` (acusador e réu não votam).
5. Após a defesa, ou 90 segundos, o acusador (ou um admin) pede `!sentenca`. A juíza (Gemini) lê tudo e decide.
6. O réu condenado pode usar `!apelar` uma vez. A Corte de Apelação pode manter ou reduzir a pena, nunca aumentar.

Outros comandos: `!caso`, `!fichacriminal [@pessoa]`, `!ranktribunal`, `!menutribunal`. Admins: `!perdoar` (reverte a pena), `!executarsentenca` (confirma uma remoção recomendada), `!tribunalconfig`.

## A IA opina, o código decide

A juíza devolve só veredito, gravidade (0 a 5), má-fé e um texto. A pena sai de regras fixas em `src/systems/ai-trial.js`:

| Gravidade | Pena |
| --- | --- |
| 0 | absolvição |
| 1 | repreensão (sem consequência) |
| 2 | advertência (soma em `!warnings`) |
| 3 | multa fictícia de 100 a 400 lâminas (cresce com a reincidência) |
| 4 e 5 | remoção |

Salvaguardas:

- Júri com 3 ou mais votos e 2/3 por inocente limita a pena a gravidade 2.
- Administradores, dono, bot e IDs protegidos nunca são removidos; viram multa ou advertência.
- Textos de acusação, defesa e depoimentos são tratados como não confiáveis (a juíza ignora ordens escritas neles) e a saída da IA é validada, sem links nem `@`.
- A IA não recebe números de telefone: só os textos do caso, a contagem do júri e a ficha do réu.
- Acusação de má-fé (absolvição com `bad_faith`) multa o acusador em até 50 lâminas.
- Limites: um caso por grupo, 3 acusações por pessoa por dia, 6 horas entre julgamentos da mesma pessoa.

## Modos (`!tribunalconfig modo ...`)

- `sugestao` (padrão): a juíza recomenda a remoção e um admin executa com `!executarsentenca` e `!confirmar`.
- `auto`: o bot remove sozinho 60 segundos após a sentença, apenas se a IA der gravidade 4 ou 5 **e** o júri (3+ votos, 2/3) também condenar. Dá tempo para `!apelar` ou `!perdoar`. Exige `modo auto confirmo` e o bot administrador.
- `off`: desativa o tribunal de IA no grupo.

`!tribunalconfig limpar` apaga o histórico do grupo.

## Comandos sem prefixo

Uma mensagem que começa com o nome de um comando funciona sem o `!`: `menu`, `perfil`, `tribunal roubou a pizza @fulano`. Regras:

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e634750689129cefb0d50d93accd63c4d9af0e5a4e729b056dfd1831ec4dfe47 -->

- Os comandos com prefixo continuam aceitos. Comandos de administração, do dono e de confirmação exigem prefixo. A exceção são pedidos explícitos dirigidos à Quanxi para abrir ou fechar o grupo.

<!-- /coderabbit-ai-generated:v1 -->
- Algumas palavras comuns (`sim`, `oi`, `caso`, `ajuda`, ...) nunca viram comando sem prefixo. A lista está em `BARE_BLOCK`, em `src/core/conversation.js`.
- Um admin desliga por grupo com `!semprefixo off`. O dono desliga em todo o bot com a configuração `global:noprefix` = `off`.

## Falar com a Quanxi

No grupo, a Quanxi responde quando alguém:

- começa a mensagem com o nome dela (`quanxi, me explica o que é inflação`);
- marca o bot;
- responde a uma mensagem dela.

No privado, ela responde a qualquer mensagem que não seja um comando. Respostas curtas, tom seco, com a persona definida em `src/core/conversation.js`.

- Limites: 1 mensagem a cada 8 segundos por pessoa e 12 por 5 minutos por grupo.
- A memória da conversa (últimas 6 trocas) fica só na RAM por 20 minutos e não vai para o banco.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:23feaaffe437435de8e4f6a2acc89b6b8c2719f3b0a52dce6215289266399b4a -->

- Para administrar as mensagens do grupo, use `Quanxi, fecha o grupo` ou `Quanxi, abre o grupo`. A primeira ordem deixa só os admins falarem; a segunda libera todos. Quem pediu e o bot precisam ser admins, e os recursos de conversa e comandos sem prefixo precisam estar ligados. `!mute` e `!unmute` continuam disponíveis.
- Essas ordens usam o roteador local e não precisam de chave. O Gemini responde à conversa; as respostas dele não executam comandos. Mensagens comuns, perguntas e negações não mudam o grupo.

<!-- /coderabbit-ai-generated:v1 -->
- Admin liga e desliga por grupo com `!falarquanxi on|off`. O dono desliga em todo o bot com `global:talk` = `off`.

## Privacidade

Os textos do caso e da conversa são enviados à API do Gemini (Google). O estado do caso fica no banco até expirar (30 minutos). O histórico guarda a acusação (até 200 caracteres), as partes e o resultado, para ficha e ranking.

## Configuração

```
GEMINI_API_KEY=sua_chave
# opcional
GEMINI_MODEL=gemini-2.5-flash
```

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:bfc44ccf093fb5673ff4c7392f299f6c40a3d4d44cb8af6c42a17265baf4b7a5 -->

Artes opcionais em `assets/quanxi/`: `tribunal-abertura.png`, `tribunal-culpado.png`, `tribunal-inocente.png`, `tribunal-ban.png`, `tribunal-menu.png`. Sem esses arquivos, o bot usa as imagens fornecidas para o projeto.

<!-- /coderabbit-ai-generated:v1 -->

# IA da Quanxi (Gemini)

Chame o bot começando a mensagem com **quanxi** (sem prefixo `!`). Exemplos:

- `quanxi, me explica o que é inflação` — qualquer pessoa, em grupo.
- `quanxi, e o contrário disso?` — ela lembra da conversa por 15 minutos (por pessoa e por chat).
- `quanxi esquece` — apaga essa memória.

O dono (`OWNER_NUMBER`, ou quem estiver em `owners`) também pode pedir em linguagem natural:

| Pedido | O que acontece |
| --- | --- |
| `quanxi, fica de olho no grupo, vou dormir` | Liga a vigia: o bot guarda as mensagens do grupo **na memória**. |
| `quanxi, fica de olho e me avisa se me marcarem` | Igual, e manda mensagem privada ao dono quando ele for marcado (no máximo 1 aviso a cada 2 min). |
| `quanxi, o que rolou?` | Resume sem encerrar a vigia. |
| `quanxi, voltei` | Encerra a vigia e resume. |
| `quanxi, para de responder aqui` / `volta a responder` | Desliga/liga a IA para os outros naquele grupo (o dono continua podendo chamar). |
| `quanxi, fala mais zoeira` | Muda o jeito de falar, em todos os chats. Para voltar: `quanxi, volta ao normal`. |

## Configuração (`.env`)

| Variável | Para quê |
| --- | --- |
| `GEMINI_API_KEY` | Obrigatória. Sem ela a função fica desligada e nada muda no bot. |
| `GEMINI_MODEL` | Modelo principal (padrão `gemini-3.8-flash`). |
| `GEMINI_FALLBACK_MODEL` | Opcional. Usado se o principal der 404, 429 ou erro do servidor. |
| `GEMINI_SEARCH=on` | Opcional. Deixa o Gemini pesquisar na web nas respostas comuns. |
| `AI_USER_LIMIT` / `AI_CHAT_LIMIT` | Pedidos por hora por pessoa (padrão 20) e por grupo (padrão 80). O dono não tem limite. |
| `TIMEZONE` | Fuso dos horários nos resumos (padrão `America/Sao_Paulo`). |

## Privacidade e limites

- A vigia guarda no máximo 500 mensagens (300 caracteres cada) por grupo, só na memória. Desliga sozinha após 14 horas e some se o processo reiniciar. Reconexões do WhatsApp **não** apagam.
- O texto guardado só vai ao Gemini quando o dono pede um resumo. Ao ligar a vigia o bot avisa o grupo.
- Fora de grupos, só o dono pode usar a IA.
- Usuários banidos e o modo manutenção são respeitados.

## Arquivos

- `src/core/quanxi-ai.js`: chamada, conversa, vigia e permissões.
- `src/systems/gemini.js`: cliente da API (nova tentativa, modelo reserva, bloqueios).
- `test/quanxi-ai.test.js`: testes com a API simulada.

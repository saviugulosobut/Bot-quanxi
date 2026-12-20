# Atualizações: conversa por nome, roleta-russa e menus

## Conversa com a Quanxi

Configure `GEMINI_API_KEY` no `.env` e reinicie o bot. O modelo padrão é o `gemini-3.5-flash-lite` (troque com `GEMINI_MODEL`); se um modelo for desligado pelo Google (erro 404), o bot tenta os outros da lista. Funciona com “quanxi, ...”, “ola quanxi”, “e aí quanxi, ...”, “me explica pix, quanxi?”, marcando o bot ou respondendo a uma mensagem dele. A mensagem citada serve de contexto. Se a IA falhar, o bot avisa uma vez a cada 10 minutos por conversa, e o motivo (código HTTP) aparece no log.

## Roleta-russa

`!roleta` (ou `!roletarussa`) puxa o gatilho de um revolver de 6 rodadas. Cada pessoa tem sua partida por grupo, que expira após 10 minutos parada. Há uma chance (50% por padrão, ajustável com `ROLETA_CHANCE` de 0 a 1) de existir uma bala em uma das 6 rodadas. Se o tiro sair, a pessoa fica 5 minutos em silêncio e a moderação apaga as mensagens que ela enviar nesse tempo; se o tambor estiver vazio, ela sobrevive às 6 rodadas. O bot precisa ser admin do grupo, o dono é imune e o silêncio fica só em memória (reiniciar o bot o zera).

## Velocidade dos menus

Menus e ajuda (categoria Geral) não consultam os dados do grupo, os metadados de grupo ficam em cache por 20 segundos e a imagem do menu é reenviada sem novo upload por 3 horas (`MEDIA_REUSE=off` desliga).

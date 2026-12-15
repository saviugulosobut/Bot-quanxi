<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7686c14432a9a221b7da4a99be870b2a01765a3c704d14f2421e0c7dace8e023 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d78b6e874060b496cba6e2715ce0282d627dac77d803b4e7a79e9fa4d54994db -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c45e14c1bb4567663d31292da168a06c88165dc641ee86fb653806fcde914bbe -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:0525f494668b028d741ae18cbf9b0d2db06aaab67db24d19665498db26769ecc -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3443490afb80cfa698285b82ac0d73c5c7d343def7264f920d5036f162220b3a -->

# Registro de desenvolvimento

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f26876a7dc5e6036783f795be207dc67d48e68fbd40a02d6c6f569f433401b90 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6afcb25674b4da1abaa388c6915eeee1517c85eb99dd508682dc5b9bdb7bcd88 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e34499bed5617305337cf075be1635443277eed8139eb0be8a8093d515dcdcff -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7b2053925c990b354037cc482044f28b166363c00bb489fd79cc55a13aa3d3b9 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b069a47ba89372747def3211d5d1f3e8ed44217c54f2a5bcf0d34aeff97f5feb -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:0ec7714465edd69d111f834d3dd76bc6fbdd76e33822e8f3555e5ab24cea6fdb -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:796d88c6e938adf6117c12dab73ea89e60d5aba21a84a378394986cbab535d85 -->

## Rodada adicional — investigação e disponibilidade

- A investigação cooperativa recebeu seis casos, totalizando dezoito; a terceira pista preserva o formato anterior de ajuda. O contrato diário tem cenas e explicações em português e inglês.
- Consultas de participantes em lembretes agora têm fila e limite de chamadas pendentes; se uma consulta ficar presa, os demais lembretes continuam com identificação genérica. Rajadas normais aguardam a fila, e o encerramento impede novas consultas.
- `crime` rejeita argumentos extras antes de alterar saldo. Os testes cobrem reinício, isolamento, limites, erros de rede e resposta perdida.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ea3a4effee5a5bb51c7f1bd0dac51c38d1e5cea462186d0166a4bdead5a56bac -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5af3c57df1ec61ebcb9ae0447ff1cd9ef49ef1c60d1141d57487866a127161a3 -->

- A busca de filmes usa a mesma identificação HTTP das demais consultas à Wikipédia. Após um retorno vazio, o ajuste foi verificado com `filme Matrix`, que retornou uma fonte real. Se o catálogo não encontrar resultados e a Wikipédia estiver indisponível, o bot informa a falha; testes reproduziram os dois problemas antes das correções.
- `npm test` passou com 603 testes, e `npm audit --omit=dev` não apontou vulnerabilidades conhecidas. Consultas públicas ao registro npm, Wikipédia, Open-Meteo, TVmaze, dicionário, pesquisa, Stack Overflow, anime, mangá, imagens, música e letras retornaram resultados esperados. A consulta pública do GitHub retornou HTTP 403 e a de notícias falhou na conexão; pareamento, ações reais em grupos e provedores opcionais autenticados permanecem sem validação.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

## Rodada adicional — desafios e estabilidade

<!-- /coderabbit-ai-generated:v1 -->

- A quarta aventura, A rádio que esperava a chuva, oferece dezesseis finais e preserva o prazo e isolamento das outras histórias. Cada um dos 150 medidores recebeu duas falas próprias combinadas com as variações por faixa.
- O contrato diário gira entre 14 desafios de raciocínio. Uma resposta por pessoa e dia UTC entre todas as conversas pode conceder 25 lâminas fictícias; a data explícita evita respostas para outro dia. Resultado e crédito são registrados atomicamente.
- Consultas de identidade e conversa têm prazos e limites de chamadas pendentes; falhas não autorizam comandos. A fila de conversa mantém rajadas válidas. Downloads autorizados recusam texto extra, tratam envio incerto sem afirmar falha do provedor e solicitam reconexão após 15 segundos sem confirmação.
- `daily`, `weekly`, `work`, o presente mensal e o resgate do festival rejeitam texto adicional antes de alterar saldo ou iniciar intervalo. Os formatos documentados seguem aceitos.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:0bd45216c757a4a9f7ad5d806b25ef3dc2240897112ae778068ce242d1bec09c -->

- `npm test` passou com 593 testes. Consultas reais ao registro npm, à Wikipédia e ao Open-Meteo retornaram resultados esperados. Pareamento, ações reais em grupos e provedores opcionais autenticados permanecem sem validação.

<!-- /coderabbit-ai-generated:v1 -->

## Rodada adicional — consentimento, jogos e rede

<!-- /coderabbit-ai-generated:v1 -->

- Salas de impostor podem ser assumidas por participante após inatividade. O responsável pode finalizar votação incompleta após dois minutos, com ao menos três votos e dois terços dos inscritos; em empate vence o impostor e só votantes vencedores recebem ponto. O resultado agregado pode ser recuperado sem revelar votos individuais.
- Códigos de doze modalidades verificam colisões sob transação; Stop, torneio e Circuito das Lanternas receberam mensagens em inglês. Menus de jogos, economia e RPG foram agrupados em seções com paginação.
- Duas criaturas de RPG receberam defesas diferentes contra ataque ou habilidade. Compras e resgates, confirmações administrativas, convites de guilda e ações de expedição rejeitam texto adicional que antes era ignorado.
- Uma consulta HTTP de corpo acima do limite aborta o transporte sem esperar indefinidamente o cancelamento do fluxo. Testes locais cobrem conexão real com servidor sintético.
- A suíte anterior à última correção passou com 557 testes; os testes dirigidos de guilda passaram em seguida. WhatsApp pareado e provedores externos permanecem sem validação real.

## Rodada adicional — retomada e variedade

<!-- /coderabbit-ai-generated:v1 -->

- Detetive, tribunal, Stop e torneio permitem que uma pessoa inscrita assuma a sala após dois minutos sem alterações. No tribunal, o novo responsável pode finalizar após dois votos; no Stop, após duas respostas; no torneio, passar um turno concede a partida ao adversário e pode decidir o campeão. A consulta não altera o prazo.
- As respostas de compatibilidade e outros comandos de diversão receberam mais frases originais; os resultados fictícios permanecem identificados como brincadeira.
- `npm test`: 509 testes passaram após a retomada do torneio, com bancos SQLite e clientes simulados. Pareamento real e ações em grupos continuam sem validação.

## Rodada adicional — jogos e conteúdo

<!-- /coderabbit-ai-generated:v1 -->

- O Circuito das Lanternas é um desafio cooperativo de 2 a 8 pessoas, com turnos, recuperação, até 20 jogadas e pontos transacionais para quem jogou na vitória. A geração foi verificada nas 120 permutações possíveis; todas têm solução em até três jogadas.
- Bingo, quiz, memória, forca e circuito permitem transferência do responsável a uma pessoa inscrita depois de dois minutos sem alterações; cada modalidade preserva a partida e seus pontos. O quiz antigo sem horário de turno mantém a espera original.
- Jogos individuais receberam 29 perguntas e listas adicionais; o detetive em grupo passou de seis para doze casos fictícios, mantendo os índices anteriores.
- `npm test`: 494 testes passaram. Clientes e identidades são simulados; o pareamento e as ações reais em grupos ainda precisam de validação.

## Rodada adicional — aniversários e atividade

<!-- /coderabbit-ai-generated:v1 -->

- `!presenteaniversario` concede 80 lâminas fictícias na data declarada no grupo, uma vez por ano UTC entre todos os grupos. Não envia mensagens automáticas; alterar ou apagar a data não remove o resgate já feito.
- O calendário respeita os bloqueios de economia e do comando ao sugerir o presente. O aviso de privacidade informa que resgates permanecem registrados após remover a data. Contagem, atividade e aniversários passaram a responder em inglês quando configurado.
- `npm test`: 479 testes passaram, incluindo virada do ano, dia bissexto, rollback, resposta perdida, isolamento, privacidade e preferências por grupo.

## Rodada adicional — terceira história

<!-- /coderabbit-ai-generated:v1 -->

- `!historia mapa` abre O mapa das janelas apagadas, com oito finais. A sessão e o final usam o mesmo isolamento, expiração e recuperação das aventuras anteriores.
- `npm test`: 473 testes passaram, incluindo as oito rotas, reinício, expiração, ausência de prêmios e ajuda atualizada.

## Rodada adicional — bingo e forja

<!-- /coderabbit-ai-generated:v1 -->

- O bingo permite que uma pessoa inscrita assuma após dois minutos sem alterações na sala, preservando estado após reinício. A transferência muda quem pode iniciar, sortear e encerrar; a consulta à cartela não reinicia o prazo.
- A oficina adiciona receitas para Lâmina da Aurora e Manto da Névoa. Ingredientes e taxa são consumidos em uma transação; itens usados saem da ficha quando a última cópia é consumida. As peças são equipáveis, negociáveis e não são vendidas diretamente pela loja.
- `npm test`: 470 testes passaram. Um teste anterior precisou ser ajustado para o menu de RPG paginado após o catálogo crescer; ele continua verificando arte e comandos, inclusive se a imagem falhar. Testes simulam resposta perdida, reinício, saldo e rollback. A conta WhatsApp real segue sem pareamento.

<!-- /coderabbit-ai-generated:v1 -->

## Continuação — relacionamentos e reconexão simulada

- As respostas de casamento, amizades, rivalidades e convites pendentes aceitam o idioma inglês configurado por grupo. Comandos e argumentos continuam em português; os testes cobrem consentimento, isolamento e ocultação de identidades.
- A simulação da entrada real encerra o primeiro cliente após uma desconexão, cria outro e retoma uma partida do banco temporário. A conta WhatsApp real ainda precisa ser pareada para verificar conexão e ações em grupos.
- `npm test`: 462 testes passaram. A prévia respondeu HTTP 200; a auditoria de dependências sem desenvolvimento na rodada anterior não apontou vulnerabilidades conhecidas.

<!-- /coderabbit-ai-generated:v1 -->

## Continuação — validação e prévia

- `src/commands/guilds.js`, `economy.js`, `market.js`, `group-settings.js`, `groups.js`, `owner.js`, `owner-ops.js`, `social.js`, `relationships.js` e `arena.js`: argumentos ambíguos e menções múltiplas são recusados em operações que exigem um alvo ou uma sintaxe específica. Confirmações anteriores permanecem e são sinalizadas.
- `src/systems/format-code.js`, `format-worker.js` e `image-tools.js`: formatação de código em worker com fila limitada e prazo; o OCR trata resposta JSON nula. Consultas de internet limitam dados externos e apresentam erros de entrada claros.
- `preview/server.js` e `preview/styles.css`: URL HTTP malformada não encerra a prévia; em telas pequenas, as categorias ficam em um seletor que funciona com teclado.
- `npm test`: 458 testes passaram. O teste de URL malformada foi reproduzido antes do reparo e passou depois; a prévia foi conferida em celular e tela ampla no Chromium. Pareamento real e serviços opcionais continuam pendentes.

<!-- /coderabbit-ai-generated:v1 -->

## Continuação — sugestões e inicialização simulada

- `src/core/registry.js`: sugestões aproximadas também consultam categorias e palavras das descrições, preservando sugestões anteriores. O cálculo é limitado e o índice é atualizado ao registrar comandos.
- `test/required-arguments-coverage.test.js`: percorre os nomes e aliases que exigem argumentos pelo roteador, verificando orientação e ausência de execução.
- `test/entrypoint-simulated.test.js` e `test-fixtures/whatsapp-smoke.cjs`: processo real de entrada com cliente, QR e identidades fictícios; verifica comandos de grupo e privados, persistência e parada. Não comprova conexão com WhatsApp.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:2bbb422838e8398c872e724ddf23551845fc5da034256229096780a446f85d06 -->

- `src/systems/group-messages.js`: rejeições de envio automático são registradas como resultado não confirmado, sem repetir o envio. O processamento continua para os demais grupos.
- `src/systems/reminders.js`: menção em grupo requer participante atual confirmado; identificadores de proprietários e de participantes não confirmados são ocultados. Consulta limitada respeita cancelamento, reagendamento e encerramento.
- `npm test`: 435 testes passaram com banco e cliente simulados. A validação com conta WhatsApp real permanece pendente.

<!-- /coderabbit-ai-generated:v1 -->


<!-- /coderabbit-ai-generated:v1 -->

## Rodada — quanxi2.txt

| Área | Alterações e verificação |
| --- | --- |
| Comandos e personalidade | `src/content/meters.txt` e `src/commands/meters.js`: 150 cenas originais, classificações por categoria, menções verificadas no grupo, disputas e rankings de uma rodada. A suíte executa todos os medidores. |
| Menus e ajuda | `src/core/build-registry.js`, `src/core/registry.js` e `src/commands/general.js`: menus divididos por permissão, catálogo paginado e busca por categoria, descrição, nome e alias. `!ajuda ban` mostra a exigência de bot administrador. Prévia conferida no Chromium da tarefa. |
| Administração | `src/core/router.js`, `src/core/moderation.js` e `src/commands/group-settings.js`: prefixo, intervalo, bloqueios de comandos e sistemas, respostas próprias e histórico. Preferências são isoladas por grupo. Registro guarda ações administrativas e remoções por filtro sem copiar a mensagem. |
| Jogos e diversão | `src/commands/arena.js`: convite com aceite, tabuleiro por turnos, prazo de inatividade, pontos e isolamento entre grupos. Simulações são explicitamente fictícias. Calendário consultável sem disparo automático. |
| Economia | `src/commands/progression.js`, `economy.js` e `src/systems/investment.js`: três profissões, pagamentos narrados, patrimônio e investimento fictício. Resgate só depois do prazo, em transação única. |
| RPG | `src/systems/rpg.js` e `src/commands/rpg.js`: campanha Os Sinos da Névoa, três regiões, inimigos e desbloqueio por nível e vitória. Vitória mostra inimigo, XP, nível e próxima ação. |
| Estabilidade | `src/core/work-queue.js`: duas operações pesadas em andamento e até oito em espera. O antiflood limita os dados em memória. `src/database/store.js`: tabelas e índice aditivos, sem recriar tabelas com dados. |
| Testes | `npm test`: 36 passaram. `npm audit --omit=dev`: zero ocorrências na árvore atual. Smoke do bot: gerou QR com diretório de dados temporário, sem conectar uma conta. |

### Problemas encontrados e corrigidos

- Medidores antes repetiam a mesma estrutura sem distinguir o contexto. O catálogo agora dá a cada um uma cena própria.
- O prefixo global impedia personalizar um grupo independente. O roteador faz a leitura do prefixo local antes de interpretar a mensagem.
- Catálogo completo podia exceder o tamanho de uma mensagem; agora é dividido em páginas. Menus grandes são enviados como texto quando excedem o tamanho de legenda adotado.
- Pico de conversões podia abrir processos em paralelo sem limite. A fila limita o trabalho e indica quando está cheia.
- O cache de Chrome deste sandbox estava ausente. `npx puppeteer browsers install chrome` restaurou o navegador exigido pelo projeto.

### Pendências

Parear conta real para testar reconexão e moderação, testar credenciais de serviços opcionais e avançar nas funcionalidades parciais descritas no [ROADMAP.md](ROADMAP.md). Não foi declarado um total de seis horas de execução.

## Rodada de continuação — 14/12/2026

- Criados mercado e leilões por grupo, com itens e lances em custódia, taxa fictícia e liquidação automática ao reiniciar ou a cada minuto. Testes cobrem devolução, lance superado, expiração e resgate único.
- Criadas guildas por grupo com aceite de convite, cofre e expedição cooperativa por turnos. O intervalo pessoal impede repetir prêmios ao recriar uma guilda ou trocar de grupo.
- Criados bingo e impostor com salas, prazo e pontuação. O papel só é consultado em conversa privada pelo participante.
- Adicionados origens fictícias, armadura, postura de defesa, foco e sangramento no RPG. A saída da armadura do inventário também remove o bônus.
- Adicionados conquistas e títulos com recompensa única e mensagens diárias configuráveis por grupo, limitadas a um envio por dia.
- Adicionada deduplicação persistente de mensagens com IDs, após checagem de permissões e argumentos. Isso prioriza execução única; uma queda durante o processamento pode exigir uma nova mensagem.
- `npm test`: 53 testes passaram. A verificação local cobre novos sistemas e preserva os testes anteriores. As tabelas foram adicionadas sem remover dados existentes.
- Permanecem pendentes pareamento e testes reais de grupo; a suíte usa identidades sintéticas.

## Rodada contínua — 14/12/2026, após 23:35 UTC

- Mercado: custódia de itens e lances, taxa de 5%, encerramento seguro e liquidação a cada minuto e ao iniciar. Testes conferem saldos, cancelamento, prazos e retomada após reinício.
- Guildas: convite aceito pelo destinatário, cofre, liderança e expedições cooperativas. Cada jogador tem intervalo de 24 horas para evitar repetição por recriação ou troca de grupo.
- RPG: origens fictícias, defesa, foco, sangramento, antídoto e armadura. Vender ou anunciar o último colete remove o equipamento. XP em dobro de fim de semana é opcional por grupo e fixado ao início da batalha.
- Jogos: bingo, impostor com papel privado e torneio eliminatório de velha. Há controles de participantes, prazo, turnos e pontos.
- Outros: conquistas e títulos com prêmio único, missões diárias e semanais baseadas em ações confirmadas, presente mensal da Quanxi, amizades e rivalidades com consentimento e proteção do bot no SQLite.
- Administração: mensagem diária opcional por grupo com envio limitado, sem repetição em falha; identificadores do dono ocultos em classificações e consultas sociais. A proteção de proprietários adicionais é revalidada na confirmação de remoção e bloqueio.
- Estabilidade: IDs de mensagens já executadas são deduplicados por sete dias. A política é de no máximo uma execução por ID; se houver queda após o registro e antes da conclusão, é preciso enviar uma nova mensagem.
- Testes: `npm test` passou com 67 testes; cenários incluem abertura de banco anterior, aceite de vínculos, torneio, leilões, anti-abuso, identidade do proprietário e roteamento. Falhas encontradas na montagem do menu e no conflito de nome do medidor foram corrigidas antes do resultado final.

Continuam pendentes as verificações com conta real de WhatsApp e serviços opcionais; veja o roadmap. O trabalho desta rodada não constitui seis horas completas.

### Continuação da rodada — 14/12/2026, até 23:57 UTC

- `src/systems/missions.js` e `src/commands/missions.js`: missões com períodos UTC, progresso escrito somente após trabalho e vitória e resgate único. Calendário ganhou evento mensal com recompensa única e XP de fim de semana opcional.
- `src/systems/social.js` e `src/commands/social.js`: amizades e rivalidades fictícias com consentimento, expiração e gatilhos que impedem envolver o bot. O conflito com o medidor `!amizade` foi corrigido usando `!convidaramizade`.
- `src/systems/tournament.js`: campeonato eliminatório com inscrição e vitória únicas. `src/systems/reputation.js`: reconhecimento limitado por pessoa, grupo e dia. Favoritos armazenam comandos por usuário.
- `src/core/connection.js`: se o navegador anterior permanecer conectado após falhas de encerramento, a reconexão aguarda antes de iniciar outro. Teste simula falha e recuperação; sessão WhatsApp real continua pendente.
- `src/systems/media.js`: leituras de mídia por blocos com limite real de 8 MB. A duração de vídeo para figurinha é verificada no arquivo; teste usa vídeo sintético com metadado incorreto.
- `src/core/privacy.js` e comandos relacionados: rankings, lista de administradores, VIPs e casais ocultam IDs de proprietários. Confirmações de remoção e bloqueio revalidam proteção de novos proprietários.
- Teste de atualização abre um banco antigo e verifica saldos, configurações, itens, RPG e relacionamentos preservados. `npm test` passou com 73 testes; teste adicional de mídia passou após isso. Uma primeira execução de integração falhou por colisão entre comando de amizade e medidor; a colisão foi corrigida e os testes foram repetidos.
- Limites reais: APIs externas configuráveis e ações com conta WhatsApp não foram verificadas ao vivo; o teste real de reconexão anterior expirou. As seis horas ainda não transcorreram nesta rodada.

### Continuação — 15/12/2026, após 00:00 UTC

- `src/core/connection.js` e `src/index.js`: cancelamento de abertura do Chrome e espera pela inicialização anterior antes de reconectar. Testes simulam navegador que aparece depois da primeira limpeza; um smoke real enviou SIGTERM durante a abertura e não encontrou Chrome restante com o perfil temporário. Sessão pareada ainda não foi testada.
- `src/systems/group-messages.js`: mensagens com janela próxima da meia-noite usam a data agendada, sem repetir ou retroceder a data do último envio.
- `src/database/store.js` e `src/systems/guilds.js`: três rotas de expedição, recompensas distintas e histórico de vitórias, derrotas e encerramentos. Batalhas anteriores sem rota preservam a Cisterna.
- `src/commands/general.js` e `src/core/registry.js`: categorias extensas são divididas em mensagens; pesquisas excessivamente longas deixam de percorrer todo o catálogo.
- Índices adicionais cobrem leilões vencidos, classificação e histórico; o teste de migração confirmou preservação de dados de banco anterior.
- Pendências: autenticação e ações de WhatsApp reais, provedores opcionais, maior diversidade narrativa e sistemas parciais do roadmap. Esta rodada continua em andamento e ainda não alcançou seis horas.

### Continuação — 15/12/2026, até 00:18 UTC

- `src/systems/story.js` e `src/commands/story.js`: aventura original com três escolhas, oito finais e sessões persistentes por conversa e pessoa; expiração, saída e limpeza limitada de sessões antigas. Testes cobrem reinício e todas as rotas.
- `src/commands/meters.js`: 24 frases por faixa combinadas à cena de cada medidor; `!forca medidor` usa a apresentação completa. Testes executam todas as faixas dos 150 medidores.
- `src/core/help.js`: exemplos de uso e observações para economia, RPG, jogos e grupo. `src/commands/economy.js` apresenta saldo anterior e atual nas operações e raridade no inventário.
- `src/core/drain.js`, `src/core/connection.js` e entregas: parada limitada quando navegador ou envio não responde; operações pendentes não usam o banco após a parada. Testes cobrem conclusão tardia e um lembrete com entrega incerta permanece salvo.
- Privacidade: números de proprietários ocultos em medidores, rankings, sorteio e torneio; `tagall` mantém as menções e não imprime esses números no texto. Relatos só são lidos pelo dono em conversa privada, agora com paginação; o aviso de privacidade informa o armazenamento do texto.
- Testes: `npm test` passou com 102 testes antes das últimas correções de privacidade; testes dirigidos posteriores de privacidade e suporte passaram. Smoke real gerou QR com dados temporários, sem parear conta, e confirmou o fechamento do Chrome.
- Pendentes: conta pareada e operações reais de grupo, integrações opcionais e sistemas parciais listados no roadmap. A rodada segue em andamento; seis horas ainda não transcorreram.

### Continuação — 15/12/2026, até 00:25 UTC

- `src/systems/group-quiz.js` e `src/commands/group-quiz.js`: quiz por turnos para 2 a 8 pessoas, duas perguntas por participante, sessões persistentes e pontos atribuídos atomicamente ao terminar. Cancelamento não pontua. Testes cobrem grupos isolados, reinício, permissões de turno e pontuação única.
- `src/systems/rpg.js`: três capítulos após a Torre, com chefes, narrativa e conquista final; teste percorre todas as novas regiões, combate completo e prêmio único. A progressão anterior é preservada.
- `src/core/moderation.js`: filtro de repetição compara o conteúdo inteiro por hash, evitando exclusão de mensagens diferentes com os mesmos 400 caracteres iniciais e sem guardar o texto no cache.
- `src/systems/sticker-worker.js` e `frame-source.js`: decodificação e composição de quadros passam para thread separada; quadros são transferidos sob demanda. FFmpeg permanece limitado e é controlado pelo processo principal. Testes verificam GIF e MP4 animados, dimensões, dados inválidos, encerramento e temporizadores.
- `src/systems/media.js`: leitura de mídia termina após 45 segundos, destrói o fluxo e pede reconexão; dados que chegam tarde são descartados. Testes cobrem espera presa, resposta tardia e referência citada tardia.
- `src/systems/achievements.js` e índices do SQLite: resgates são carregados em uma consulta e buscas de mercado, guilda e propostas vencidas usam índices. Testes de plano e migração passaram.
- `npm test` passou com 116 testes antes da expansão da campanha; os testes dirigidos dos novos capítulos passaram depois. Continua pendente a verificação com conta WhatsApp pareada e serviços opcionais. Esta rodada ainda não alcançou seis horas.

### Continuação — 15/12/2026, até 00:32 UTC

- `src/systems/game-sessions.js`: novos jogos individuais expiram após 30 minutos de inatividade; registros anteriores sem prazo permanecem jogáveis. Limpeza em lotes preserva essas sessões antigas. Adivinhação passou a aceitar zeros à esquerda; Stop informa que usa lista limitada de palavras. Testes cobrem expiração, migração e pontuação.
- `src/systems/market.js`: anúncios vencidos são liquidados em lotes com intervalo no laço de eventos; a parada cancela a continuação. Anúncios vencidos não aparecem como ativos nem impedem novas ofertas enquanto aguardam liquidação. Teste inicial teve expectativa incorreta sobre o estoque de exemplo; o valor foi corrigido após conferir a fixture e a verificação passou.
- `src/database/store.js`: criação e migração de esquema agora são atômicas. Ao atualizar diretamente de um banco com armadura na coluna antiga, um colete ainda no inventário é migrado para a tabela de equipamento. Se a tabela nova já existia, o estado atual é preservado por ser impossível distinguir equipamento antigo de uma remoção intencional; `!equipar armadura` restaura o colete manualmente. Testes também verificam rollback de esquema incompatível.
- `src/commands/rpg.js`: perfil mostra origem, equipamentos e os mesmos atributos usados no combate. Uma verificação percorreu os 44 aliases registrados no roteador com dados sintéticos e sem argumentos.
- A prévia Chromium foi atualizada e mostra o quiz em grupo. `npm test` passou com 118 testes antes das alterações de sessão e migração; testes dirigidos dessas mudanças passaram. O smoke de QR mais recente esperou 65 segundos sem receber QR; um smoke anterior gerou QR. Nenhuma conta foi pareada.
- Continuam pendentes operações reais de grupo, serviços opcionais e recursos parciais do roadmap. As seis horas da rodada ainda não transcorreram.

### Continuação — 15/12/2026, após 00:35 UTC

- `src/systems/group-stop.js` e `src/commands/group-stop.js`: Stop coletivo com lista pública de palavras aceitas, submissão privada por código, pontuação por exclusividade, encerramento controlado e sessões isoladas. Testes cobrem participação, duplicidade, prazo, grupos e resultado único.
- `src/commands/party.js`: o impostor mostra o prefixo global correto para consulta privada quando o grupo usa prefixo personalizado.
- `src/core/language.js`, roteador e menus: cada grupo pode escolher português ou inglês para títulos de menus e avisos. Nomes, descrições e demais respostas seguem em português; essa limitação aparece na própria interface. Testes verificam isolamento entre grupos e permissão de administrador.
- `src/commands/community.js` e roteador: a ajuda identifica a exigência VIP de `!viptema` e o roteador também verifica o status.
- `src/commands/search.js`: respostas de fontes externas são limitadas a 2 MB e campos/quantidade exibidos são limitados; resultados parciais permanecem disponíveis se uma fonte falhar. Testes simulam dados grandes, cabeçalho enganoso e coordenadas inválidas.
- A suíte completa passou com 133 testes antes das alterações de idioma e pesquisa; os testes dirigidos posteriores passaram. A conexão real ainda depende de conta pareada. A rodada está em andamento e não alcançou seis horas.

### Continuação — 15/12/2026, após 00:40 UTC

- `assets/quanxi/rpg.svg` e `medidores.svg`, com PNGs correspondentes: novas artes vetoriais originais para RPG e medidores, com proveniência incorporada nos arquivos gerados. A prévia Chromium mostra cada arte e permite alternar os títulos de menus entre português e inglês.
- `src/core/pagination.js` e `src/core/build-registry.js`: menus longos enviam uma arte e páginas de texto; em caso de falha no envio da imagem, o texto continua disponível. Testes cobrem limite de página e caracteres Unicode.
- `src/commands/meters.js`: o catálogo tem paginação explícita; teste percorre as nove páginas e encontra todos os 150 medidores.
- `npm test` passou com 136 testes antes das mudanças de arte e paginação; os testes dirigidos posteriores passaram. A última tentativa de inicialização de WhatsApp esperou 65 segundos sem gerar QR; uma execução anterior gerou o QR sem parear conta. O trabalho continua em andamento.

### Continuação — 15/12/2026, até 00:50 UTC

- `src/systems/birthdays.js`: aniversários são ordenados pela próxima data real, incluindo virada de ano e 29 de fevereiro; teste cobre isolamento entre grupos e ocultação de proprietário.
- `src/systems/social.js` e `src/commands/social.js`: aceites e encerramentos são registrados atomicamente; `!vinculos` mostra somente vínculos próprios no grupo e `!historicosocial` lista eventos próprios desde a ativação. Identidades protegidas ou não confirmadas não são expostas.
- `src/systems/events.js` e `src/commands/economy.js`: feira opcional por grupo dá desconto de 20% na loja aos fins de semana UTC. Testes verificam que revender à loja não cria lucro automático.
- `src/database/store.js`: índices para consultas sociais e mercado; testes conferem os planos de consulta e preservação de dados.
- `npm test` passou com 146 testes, usando dados sintéticos. O último smoke de conexão expirou sem QR; o pareamento e as ações reais de grupo seguem pendentes. A rodada continua em andamento e não alcançou seis horas.

### Continuação — 15/12/2026, até 00:56 UTC

- `src/core/router.js` e `privacy.js`: a identidade privada usa o remetente da conversa; resolução LID exige que a resposta identifique o mesmo LID consultado. Tipo de conversa inconsistente é recusado. A biblioteca instalada fornece ambos os identificadores quando resolve um LID; testes cobrem resposta incompleta, divergente e falsificação simulada.
- `src/commands/groups.js` e `group-settings.js`: advertências e remoção de avisos exigem membro do grupo e registram alterações em transação. O histórico distingue tentativas de alterações locais; registros anteriores são exibidos com resultado desconhecido.
- `src/commands/owner.js`: `!listvip` passou a exigir conversa privada e ganhou paginação; números de proprietários continuam ocultos.
- `src/systems/broadcast.js`: removido limite silencioso de 20 grupos nos comunicados. Envio percorre os inscritos com pausa, revalida cada inscrição, impede distribuição concorrente e para em timeout com resultado desconhecido. Testes simulam 25 grupos, cancelamento, falha, concorrência e desligamento sem acesso tardio ao banco.
- `npm test` passou com 154 testes antes da verificação mais estrita de LID; depois disso, 22 testes dirigidos de identidade, privacidade, permissões e vínculos passaram. Nenhum grupo real recebeu comunicado de teste. Conexão pareada e provedores opcionais continuam pendentes. A rodada não alcançou seis horas.

### Continuação — 15/12/2026, até 01:00 UTC

- `src/core/privacy.js`, comandos de convite e `src/systems/reminders.js`: convites, simulações e lembretes em grupo deixam de reproduzir identificadores de proprietários; menções de outros participantes continuam. Interações fictícias verificam que a pessoa marcada participa do grupo. Testes cobrem os fluxos com usuários sintéticos.
- `src/systems/reminders.js`, `src/commands/reminders.js` e `src/database/store.js`: lista pessoal por conversa, cancelamento e reagendamento. Um envio sem resposta por 15 segundos é marcado como incerto e solicita reconexão; não é repetido automaticamente. Operações já iniciadas podem chegar após cancelamento ou reagendamento. Falhas explícitas continuam com tentativa após um minuto; uma queda após o envio ainda pode causar duplicação.
- A migração aditiva preserva lembretes anteriores. Testes dirigidos passaram para timeout, conexão interrompida, reagendamento durante envio, cancelamento em lote e migração. A verificação real com WhatsApp permanece pendente.

### Continuação — 15/12/2026, após 01:00 UTC

- `src/systems/party-cleanup.js`: testes reproduziram a falha de reabrir quiz e Stop quando havia mais de 100 sessões expiradas. A limpeza agora libera primeiro a sessão expirada do grupo e processa até 100 registros adicionais; bingo e torneio também passaram de limpeza ilimitada para lotes. Salas ativas são preservadas.
- `src/systems/group-messages.js`: um envio automático preso por 15 segundos interrompe a fila e solicita reconexão. Como a entrega é incerta, o item reivindicado não é repetido; as demais mensagens ainda na janela podem ser processadas após reconectar. Testes simulam atraso, encerramento e retomada.
- `src/commands/tools.js` e `sticker-extras.js`: QR informa limite quando texto multibyte excede a capacidade; JSON truncado é identificado como trecho; `!figpack` inclui as artes de RPG e medidores. Testes usam QR PNG e WebP animado reais com quadros diferentes gerados pelo FFmpeg.
- `src/systems/detective.js` e `src/commands/detective.js`: seis casos com personagens fictícios, inscrições para 2 a 8 jogadores, pistas e hipóteses por turno, expiração e encerramento. Quem abriu pode passar turno parado após dois minutos; somente participantes que agiram recebem ponto, uma vez por dia UTC por grupo. Testes cobrem persistência, privacidade, turno, perda, limite diário e salas isoladas.

### Continuação — 15/12/2026, após 01:08 UTC

- `src/commands/stickers.js` e `src/systems/media.js`: `sticker` e `toimg` agora consultam a mensagem citada uma vez dentro do prazo de 45 segundos. Vídeo declarado longo continua sendo rejeitado antes do download. Testes simulam citação que não responde, resposta tardia e mídia ausente; a conversão animada foi testada separadamente.
- `src/commands/economy.js` e `src/systems/economy.js`: `!roubar` passou a exigir grupo e participante verificável, e a transação protege proprietários e o bot. O comando antes aceitava alvos fora do grupo; a mudança atende à proteção solicitada e afeta o uso privado. Testes conferem saldos, permissões e bloqueio dentro da transação.
- `src/commands/groups.js`: proprietários e o bot também não recebem advertências. Testes cobrem proprietário principal, adicional e conta do bot.
- `src/commands/party.js`: corrigida mensagem que afirmava incorretamente que o voto do impostor era secreto. O comando permanece no grupo e informa que a escolha é visível; fluxo de roteamento testado.

### Continuação — 15/12/2026, após 01:12 UTC

- `src/commands/providers.js`: títulos, descrições e links das pesquisas são limitados; traduções mantêm quebras de linha e são abreviadas quando necessário. Link inválido é informado como indisponível. Anime e mangá tentam Jikan quando o catálogo principal está vazio; filmes podem consultar a Wikipédia se o catálogo principal falhar.
- O serviço principal de `!define` respondeu HTTP 403 neste ambiente. Foi adicionada alternativa Datamuse, restrita à palavra exata e com atribuição a Wiktionary e WordNet; o fluxo retornou definição em teste de rede real. Séries, anime e filmes também retornaram resultados reais após a revisão. Testes com respostas sintéticas cobrem limites, links e falha da fonte principal.

### Continuação — 15/12/2026, após 01:15 UTC

- `src/core/privacy.js` e comandos de jogos, aniversários, vínculos, relacionamento, reputação e guilda: listas e turnos confirmam a participação atual antes de mostrar ou mencionar identificadores. Quando a confirmação falha, usam um rótulo genérico. LIDs são resolvidos em lotes; consultas desnecessárias são evitadas. Testes cobrem saída de membros, LID, proprietário e ausência da lista de participantes.
- `src/systems/group-quiz.js` e `src/commands/group-quiz.js`: quem abriu o quiz pode passar um turno inativo após dois minutos; a pergunta pulada não pontua. Testes cobrem permissão, prazo, pontuação única e partidas antigas sem o novo horário.
- `src/systems/rpg.js`: poção não é consumida quando a vida individual já está cheia, preservando a mesma regra da expedição em equipe. Teste verifica que a poção e o combate permanecem intactos e que a cura após dano funciona.

### Continuação — 15/12/2026, após 01:20 UTC

- `src/database/recovery.js` e `validate-restore.js`: a restauração migra e valida primeiro uma cópia temporária, verificando as colunas exigidas e testando as oito proteções de identidade em transação revertida. Um SQLite íntegro porém incompatível, que antes seria aceito, agora é recusado antes da substituição. Testes confirmam que o banco atual fica intacto, que backups antigos compatíveis continuam aceitos e que os dados sintéticos de validação não persistem.
- O marcador de restauração permanece se o backup for recusado. O README explica como cancelar a tentativa antes de reiniciar ou selecionar outro backup.

### Continuação — 15/12/2026, após 01:24 UTC

- `test/provider-local-integration.test.js`: provedor HTTP sintético verificou contratos de tradução, OCR, remoção de fundo e captura, incluindo conteúdo, imagens, autenticação de teste e bloqueio de endereço local como alvo de captura. Nenhum desses serviços externos foi autenticado ou validado de verdade.
- `src/database/atomic-backup.js`, `store.js`, `recovery.js` e `index.js`: cópias são feitas em diretório temporário privado e publicadas por renomeação após sucesso; falha preserva o backup anterior. No encerramento, cópias pendentes recebem cancelamento e o fechamento do banco aguarda a conclusão; se exceder cinco segundos, o fechamento é adiado e o processo indica erro. Testes cobrem falha parcial, permissões, snapshot SQLite e cancelamento.
- A biblioteca do WhatsApp resolve o blob de mídia no Chrome antes de disponibilizar o stream; o limite posterior de 8 MB não é um teto de memória garantido para o navegador.

### Continuação — 15/12/2026, após 01:28 UTC

- `src/systems/rpg.js`, `src/commands/rpg.js` e `src/database/store.js`: cada uma das cinco classes ganhou um talento opcional, com efeito descrito no perfil e em `!classes` e intervalo de duas ações entre usos. O estado é persistente durante o combate e limpo na vitória ou derrota; batalhas anteriores sem a nova tabela continuam utilizáveis. A ação `!habilidade` mantém o cálculo anterior. Testes cobrem cada classe, redução de dano, cura, sangramento, intervalo e migração.

### Continuação — 15/12/2026, após 01:31 UTC

- `src/systems/rpg.js`: ações inválidas ou sem item são verificadas antes de aplicar o sangramento; uma tentativa impossível não encerra o combate nem consome o turno. Testes cobrem poção, antídoto, foco e ação inválida com vida baixa.
- `src/systems/history-cleanup.js` e `src/commands/owner-ops.js`: limpeza manual de histórico de comandos ou moderação anterior a 30–3650 dias, restrita ao proprietário principal no privado e confirmada antes da exclusão. A operação usa lotes, não altera backups e interrompe a limpeza se a conexão acabar. Testes cobrem permissões, cancelamento, retenção de dados recentes, concorrência e interrupção.

### Continuação — 15/12/2026, após 01:33 UTC

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b4647e7bc2323dfb3b47282da674b58efc168c4a53f6fed45e0b0f5105d604a9 -->

- `src/systems/tribunal.js` e `src/commands/tribunal.js`: tribunal com cinco casos fictícios, 3 a 12 participantes, falas por turno, opção de passar turno parado e votação pública. O bot registra apenas andamento e votos; o texto das falas continua visível na conversa, mas não é copiado para o banco. A rodada pode terminar após todos votarem ou ser finalizada por quem abriu com ao menos dois votos. Não distribui pontos. Testes cobrem reinício, isolamento, expiração, privacidade, empate e encerramento único.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f6db4f7a626c0d6225ae507e6ae028db2dd1ce8f999bc45148661e54c0951675 -->

- Tribunal: a decisão agregada pode ser recuperada após falha ou reinício, sem guardar falas ou votos individuais no resultado final; o responsável pode removê-la e um novo tribunal a substitui.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ca9f28ba89720fe238003a64f84b1f469cfa447b74aeb542fd2bc87cec07edae -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:300eb6b8f8d66cf4a0f4516f1180d75dd65e07313fbcaffd9ff177784d7fd32e -->

- Torneio: `!torneioatual` recupera inscrições, tabuleiro e campeão após falha ou reinício; o resultado pode ser removido ou substituído sem repetir a premiação. Quem abriu pode conceder uma partida ao adversário após dois minutos de turno parado; isso pode decidir o campeão e sua premiação.

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:da83bdc9e0e2d920ede0c474baf07b75f454bd8fd30975f044ab1a89cd9c6868 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:2a09cde78bbf5bec1a2c79416f359d3dd639410b40bff974e41b8804abf90bd9 -->

- Duelo: `!dueloatual` recupera convite, tabuleiro ou resultado após falha ou reinício. A vitória é pontuada uma vez e a jogada final é revertida se a gravação falhar. Duelos expirados são limpos em lotes na mesma transação de abertura; o índice é criado em bancos existentes sem modificar partidas válidas.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c2cc73f7aeaec4ac9f35ea95db7f1bd6b509e5ad8b2b7779c5dd58c8f2df3938 -->

- Batalha naval: duas pessoas jogam por turnos em tabuleiros 5×5, com navios consultáveis somente pelo participante no privado, consulta pública dos ataques, prazo e premiação transacional. Testes cobrem isolamento, sigilo, reinício, cancelamento e falha de pontuação.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b37de358d688cd58a4a84974c45a8bf7821ab6d544b0b8237bd53869f0b5be64 -->

- Festival mensal opcional por grupo: metas de pontos coletivos e pessoais usam a temporada existente, com recompensa global limitada a uma por pessoa e mês. Testes verificam permissão, virada UTC, integração com duelos e rollback do crédito.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:60f5d6d69389a99fec731a65cb6ab80440850824558bf5d499116fa3c792180e -->

- RPG: vitória e derrota ficam consultáveis com `!ultimocombate` após falha ou reinício, sem repetir prêmios. O resultado é temporário, pode ser removido pela própria pessoa e é substituído ao começar outra luta.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:af72bde2c4a885242eb6797320c1b452290f302934fe2111ec4fbd94f88c8f93 -->

- Equipamentos: lança, catalisador e couraça oferecem escolhas de ataque, habilidade e defesa. Venda, presente e custódia removem somente o item realmente equipado quando sua última cópia sai do inventário; testes verificam bônus em combate e rollback.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:9cdd3a5046b850ff07ece68627d9c6c0a2d7d67d34ba21f52bcf3c0050c34cb9 -->

- Histórias: uma segunda aventura original tem oito finais e preserva sessões da primeira. O último final pode ser consultado após falha ou reinício, com expiração e remoção pela própria pessoa.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:61609977f6b9e865c60916c216b875e26e19131a4fc52fcbe70c64634997bef0 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c8a13bc25d7649b1c0835c693d366d06ff0fb9d13d76ef49e5e3a271de88141e -->

- RPG: masmorra individual de três salas com vida entre encontros, poções e foco, limite de uma vitória diária UTC, progresso de missões e XP opcional em dobro. Testes cobrem uma partida completa, virada de data, migração, rollback e recuperação após falha de envio. Cada sala informa a ação que explora a fraqueza do adversário e concede três pontos extras de dano.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:dc312be76b3a05013812f7516200060e07aecc85145968e9c06a5d78e4824ab9 -->

- Ajuda: todos os comandos com sintaxe têm exemplos; notas distinguem códigos e links ilustrativos, e o prazo das histórias reflete as escolhas. O menu de figurinhas deixa de mostrar índice nos comandos que o ignoram.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:996b12ef8a5aea16ce4f744940c0c6efbbb345731c49b5b27001c170d02f4ec1 -->

- Idioma: festival e calendário de eventos respondem em inglês nos grupos configurados; nomes e argumentos dos comandos continuam em português. A opção da segunda história também aparece no menu em inglês.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:04d193dd5a1dfaf68ce4a498ffd4f693b8919613f50efae49624cba3e3a072dc -->

- Jogos individuais: `!resultadojogo` recupera vitórias e derrotas recentes por tipo e conversa, incluindo tabuleiros, sem repetir pontos. O registro pode ser removido e é substituído por outra rodada.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:14340d4ffde46ae033ff115cebe4e02082e6ecb1555a34b8c34f8d0d560fd4d1 -->

- Batalha naval: mensagens e regras seguem o idioma do grupo; o tabuleiro privado usa esse idioma somente após verificar a participação.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:010b98ec02828daeb25344297a3c90b3e5a284e2596ea7e038ed78137e4cbfc0 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:dae3d8345dc7fcc2532f3e2bc4aa83ca000d7873dc028070714545b6dcc4f609 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e91f9d1256bef0fd2713d89ff4dd8a41a87d1ab8690ce88fd501bb815bc3b039 -->

- Estatísticas pessoais: `!meuprogresso` agrega dados próprios no privado, limita a consulta de histórico e considera investimento e lances em custódia uma vez. O roteador registra o uso do comando normalmente.

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6567e6f857cd62f9df8a71e4af48ffc93d726f05b8b6840bf59cdc6341de7a8c -->

- Conquistas: masmorra, festival e vitória naval desbloqueiam prêmios únicos. O marco naval é gravado na transação da vitória e não infere resultados antigos a partir do placar agregado.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e0cfb55b10bbbbb6ee9f80842d6fa93da80be76b047e83369967dea6b603b7a5 -->

- Restauração: a cópia temporária deve preservar unicidade das chaves e geração automática de IDs quando necessária. Índices únicos equivalentes são aceitos; backups sem essas garantias são recusados antes de tocar no banco atual.
- YouTube: resultados e identificadores são limitados e validados; miniaturas aceitam apenas o domínio esperado e listas longas seguem em texto. Testes usam respostas sintéticas da API e preservam o tratamento de envio incerto.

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

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

### Continuação — 15/12/2026, após 01:36 UTC

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:91beb39dea8c93fbe0893b21232206938f2c2c6b428bcdcf05a0765dc48634a0 -->

- `src/content/prompts.js` e `src/commands/games.js`: ampliados verdade e desafio para 24 sugestões cada e criada `!confissao` com 24 perguntas voluntárias. Não há coleta nem armazenamento de respostas pelo bot; respostas enviadas em grupo permanecem visíveis na conversa. Teste verifica variedade, limites e registro do comando.

### Continuação — 15/12/2026, após 01:40 UTC

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a3d67076cdcf72052bd4e2bd75709e1aac1c199de4a5b759f3a059b0fd8dace9 -->

- `src/core/moderation.js`: a moderação marca eventos identificados antes de aguardar operações assíncronas, evitando contagens duplicadas no antiflood e remoções repetidas. A memória é limitada a 5.000 IDs e dois minutos; mensagens sem ID mantêm o processamento anterior. Testes cobrem concorrência, separação entre grupos e expiração.

### Continuação — 15/12/2026, após 01:42 UTC

- `src/commands/economy.js`: corrigida importação ausente que impedia `!presentear` de transferir itens. O teste completo pelo roteador reproduziu a falha antes da correção e confirmou envio, preservação dos itens em erros e deduplicação depois.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:dc3e3b60ac7b076b171c01bc58789bd3572ab86ebdc7602ec97c0781f40c0321 -->

- `src/core/router.js`: quando ocorre erro que pode ter acontecido depois da operação, a resposta pede que a pessoa confira o estado antes de repetir. Uma falha ao enviar a confirmação do presente não é mais apresentada como falha da transferência.
- `src/core/in-flight.js`, `index.js`, `router.js` e `moderation.js`: na parada, comandos já iniciados são acompanhados e o fechamento do banco aguarda seu término; se exceder cinco segundos, é adiado. Tarefas de mídia ainda na fila não iniciam após a conexão parar. Resoluções tardias de conversa, identidade e alvo são interrompidas; uma exclusão já enviada pode terminar sem ser registrada após a parada. Testes simulam essas situações com banco fechado e sem sessão real.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f91ac4cb494497489101d6d309105eaab5d69e33db8545c4029a50245e496df1 -->

- `src/systems/public-network.js`: a verificação de site ganhou prazos para DNS e conexão, sem alterar a validação de endereços públicos. Uma resolução DNS subjacente pode continuar no sistema operacional depois do prazo, mas não inicia conexão quando retorna tarde.
- `src/core/work-queue.js`, `router.js` e `public-network.js`: pesquisas e consultas de rede compartilham fila de quatro operações simultâneas e dezesseis em espera; operações locais permanecem disponíveis. A consulta DNS cancela seu resolvedor após o prazo. Testes cobrem saturação e retomada, e uma consulta HTTP real a `example.com` respondeu 200.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f9843f781a5ef6b04570e543644ae552c7054c52d80068aeedf9748060d475a9 -->

- `src/core/external-format.js`, `search.js` e `providers.js`: pesquisas compartilham validação de links e evitam cortar pares Unicode. `youtube.js` não repete o resultado em texto quando o envio da miniatura tem resultado desconhecido; teste reproduziu a falha anterior.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:da6c43eb8cdb5b3b636c1079751649b280ea8e639f7c08d1b1a8d40910c35396 -->

- `src/commands/relationships.js` e `social.js`: convites mostram remetente e destinatário, preservando a privacidade do proprietário. Uma falha ao enviar o aviso não é confundida com falha na criação do pedido. `!pedidos` permite consultar pedidos enviados e recebidos ainda válidos no grupo, com paginação e sem mostrar identidades indisponíveis; testes cobrem isolamento, expiração e privacidade.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:462632bd2f99fad2ab435b9f64bb94e78f4fbb0937cc6576bc062c36e69dc331 -->

- `src/core/help.js`, `router.js` e `general.js`: ajuda separa sintaxe e exemplos concretos; quando não há exemplo escrito, não apresenta a sintaxe como exemplo. Foram adicionados exemplos para administração, pesquisas, ferramentas, mídia e jogos, com avisos para mídia citada e serviços externos. O comando de senha agora declara no catálogo a exigência já existente de conversa privada. Testes verificam o prefixo, alias de YouTube e execução do exemplo da calculadora.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:90c007f6749d2157802292a490166f5785f86c8d3dd034735d081a99451c09d3 -->

- `src/core/english.js`, `registry.js`, `general.js` e prévia: parte das descrições e sintaxes agora é traduzida para inglês por grupo, e a busca reconhece as descrições traduzidas. A versão anterior documentava todas as descrições em português; esta ampliação atende ao pedido de idioma por grupo, mantendo nomes e palavras aceitas dos comandos. A tradução continua parcial e é identificada como tal em menus, configuração, prévia e README. Testes preservam a saída portuguesa e verificam isolamento entre grupos e busca em inglês.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:65afc3f640b93a5e6a10d308e46a399579184d46947a550540698077120d06db -->

- `src/commands/economy.js`, `general.js`, `reminders.js` e `src/systems/reminders.js`: saldo, recompensas, depósitos, saques, transferências e lembretes têm respostas em inglês nos grupos que escolheram esse idioma. O conteúdo de lembretes é mantido como foi escrito; envios continuam ocultando proprietários. Testes conferem valores, idioma por grupo, erros e privacidade.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8341b16dde00127a7f1f18d79f5a04fcdd5d33909c086059a2fa9d7c84f4d2a9 -->

- `src/core/reply.js` e comandos de quiz, Stop, detetive, tribunal, torneio, guildas, vínculos e reputação: falhas ao enviar respostas não são apresentadas como erro de regras depois de uma ação já registrada. Testes confirmam recuperação do quiz e preservação de um reconhecimento após falha simulada.
- `src/database/store.js` e `src/systems/social.js`: convites expirados são removidos em lotes de até 100, além do registro expirado do destinatário selecionado. Um índice aditivo acelera a limpeza social; pedidos válidos preservam suas regras anteriores. Testes cobrem atraso com 250 registros, limite de expiração, upgrade e restauração.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b369dc5100319c769a3673dff1130c8223c7b94a57c1ff22bbd84ed848c62409 -->

- `src/systems/invitations.js` e `relationships.js`: `!retirarpedido` permite retirar apenas o próprio convite válido no grupo. Quando houver vários do mesmo tipo, exige identificação do destinatário; um aviso já enviado pode ter sido recebido. Testes cobrem autorização, ambiguidade, expiração, grupos e rejeição de aceite posterior.
- `src/core/connection.js`: quando o encerramento do cliente anterior não responde, a reconexão registra a espera e agenda nova verificação sem iniciar outro navegador. Teste confirma retomada após o encerramento finalmente terminar; a reconexão pareada real continua pendente.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:56878fff920b2b4fd6c2d38e435b02cffbf728a8c69b4d5cfda2a49812df4679 -->

- `src/commands/groups.js`: a revogação do convite só é anunciada como concluída quando a biblioteca devolve um novo código; resposta ausente é tratada como resultado não confirmado, sem revelar o código. Teste exercita a confirmação pelo roteador.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:491b967c75a10728b12aac4ce41bbec3026d96fdb272cf7caf71bde8cb232011 -->

- `src/systems/reports.js`, `community.js` e `store.js`: cada autor pode consultar e apagar os próprios relatos no privado; a lista administrativa existente continua disponível aos proprietários. Uma sequência aditiva preserva os IDs existentes e evita reutilização após exclusão no banco atual. Backups anteriores e a mensagem original no WhatsApp não são alterados; restaurar uma cópia antiga também restaura sua sequência. Testes cobrem migração, isolamento, falha transacional, reinício e preservação de backup.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8a1e3ab9eb6494f71ebb637f952e49ac6854b5887007f644ccec1678a03812a7 -->

- `src/core/registry.js`: o catálogo agora sinaliza quando um comando exige conversa privada, bot administrador ou dono principal, de acordo com as permissões já aplicadas pelo roteador. Testes cobrem os rótulos nos dois idiomas e a paginação dos menus.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3233defaff406ff2c9ae8679f2dbf7420875699bfa800e4f0471fba71ba03d20 -->

- `src/systems/group-rps.js` e `src/commands/group-rps.js`: jokenpô entre duas pessoas com convite e aceite, escolhas no privado, isolamento por grupo e expiração. O resultado é consultado no grupo após as duas jogadas, sem mencionar novamente as pessoas; vitória rende um ponto uma vez e empate não pontua. As escolhas ficam temporariamente no banco. Testes cobrem proteção do bot e do proprietário, reinício, grupos, empate, pontos únicos e limpeza de sessões antigas.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:36f22098caf8cb96fa75b85b6ababa6843f00faa775199e91261941aa6fb3acc -->

- `src/systems/rpg.js` e `src/commands/rpg.js`: `!combate` recupera vida e efeitos da luta atual, inclusive em sessões antigas sem os estados adicionais; `!fugir` encerra a luta do próprio jogador sem prêmio. A próxima batalha começa com vida cheia. Testes cobrem isolamento, itens, ausência de recompensa e rollback de falha.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:55caaa573c6537f2f31a8a327990261502215174a4a1065ab862c85cd58be416 -->

- `src/systems/games.js` e `src/commands/games.js`: `!jogoatual` recupera a pergunta, dicas e tentativas do jogo individual sem revelar a solução e renova o prazo. Sessões antigas de quiz, palavras, detetive, Stop, forca, adivinhação e anagrama podem ser recuperadas; em matemática antiga os números não eram salvos, então a pergunta não pode ser reconstruída. Testes cobrem as oito modalidades, isolamento, expiração e compatibilidade.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:cc4c60a624d3b8dd6185006248766cf2bf2140587174157ed5cea1c317c20ddd -->

- `src/database/store.js`, `src/systems/achievements.js` e `owner-ops.js`: a conquista de cinco comandos usa uma contagem aditiva limitada a cinco, preservando seu progresso quando o histórico é limpo. A versão anterior calculava a conquista apenas com os registros existentes, portanto a limpeza podia reduzir o progresso; registros já apagados antes da migração não podem ser recuperados. O aviso de limpeza e `!privacidade` informam a contagem retida. Testes cobrem migração, rollback e restauração.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:0f5e5ff3d9cfa8e1d116d7fb26f22c411feb1474919f1713247a891f2f1a3baa -->

- `src/systems/wealth.js`, `economy.js` e `progression.js`: o patrimônio agora inclui lances em custódia, e o ranking inclui investimento e lances reservados. Antes, o patrimônio mostrava apenas carteira, banco e investimento, e o ranking somava carteira e banco; os totais exibidos mudam para incluir os valores ainda retidos. Um índice aditivo apoia a consulta. Testes cobrem lances superados, liquidação, resgate e ausência de dupla contagem.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a21147beeab56abc9086178dd8ab405388ca836c60c6ac42fb662e37a0d37a7a -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:453128e0acf8f0d569279e86af9a3e2f6fb3d0cc1870ad828641c2cfe9c94001 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:91c54e1e666a3ee0497bdff897e6d3612da61e93e3eab9e76502f23260ce43a5 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6f7144227b1b401ee81c81c92e28f31888db9eb81f6ce6fb7cfa3a8e4690dcb2 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7e69b68bfdb14df2a4d51bd25946a065cf9463fcaa4e37d71c3a05d763b26922 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:235684f9e6cc91a4cb61b203eb470ffa455b45d23f3bc1a1855906de4dec6e68 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:4a04816bc5bbba909b459c17e2a8a102f38b3390363e7e7037702912144d3fae -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a09203f2d24b03ce98f86d0a7a3fc200ab5e85bc1dee1e6d1ad667c723723de0 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a6bad161a2e3c31852086977c74f7419c7c05a625c440c64c7eebef25081d375 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8bee29ac77508eb082851075a3b47902531d79bbfcf4718470a508c5923ac41e -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:654499c44be3e3424cd1bbe5b697b0ee6eea3ce2750b042bda0984b935bc2921 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d21d7ce34bd62fcdf27430136c304769d4898aa90f08a7630f3c9fb5e083284d -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8c79ce9b2f3dff5ffed7df630d720d84b0f33464cab53f87f542bb4417bb4fed -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:be6b0b677e3ea2e495e332211c71782769c6d6ecfac0d29327ae33a9569cc445 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:1fbe711ce08741b2a3a7c1ccc0c2a262ba3fc53ad7b53852b6d50d8061fe2ad5 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d6bebc9a6e490e5a8f202a0b241af9c30ec22df778e6a41fb9c223ff79346fd0 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ccbb809cb82b42c5a3d3033dbf41c50b12d93c32d10100df11eab4893bba241e -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8f14520cdeaacb0635fa4df6b99b002f1143add672895987cc0d146346531ef7 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ea9dfff91ba968d079543cb4e7b45ed7711cd7f9be9ef39358966ea4bb3f347d -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:1c502e9b01d1c0fc2bb204ce0abb12c520eb71724fdafa4970b3a93fec40d760 -->

- `src/systems/detective.js` e `src/systems/tribunal.js`: sessões antigas sem horário de turno usam o prazo existente para manter a espera de dois minutos antes de passar.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:cce762f69267818f1deb0531e38f04f65f87a563579a02046325ba5f80828508 -->

- `src/systems/detective.js` e `src/commands/detective.js`: o desfecho fictício fica recuperável após falha ou reinício sem repetir pontos; nova investigação ou o anfitrião removem o resultado.
- `src/systems/group-stop.js` e `src/commands/group-stop.js`: `!stopatual`

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 --> recupera o código e o progresso sem revelar respostas antes do fim, e apresenta o resultado público após encerramento. As respostas do resultado ficam temporariamente no banco até limpeza, fechamento ou nova rodada.
- `src/systems/group-quiz.js` e `src/commands/group-quiz.js`: o resultado fica recuperável após resposta perdida ou reinício, sem repetir pontos; uma nova rodada ou o anfitrião podem removê-lo.

<!-- /coderabbit-ai-generated:v1 -->
- `src/systems/party.js` e `src/commands/party.js`:

<!-- /coderabbit-ai-generated:v1 --> `!salajogo` recupera sala e resultado de bingo ou impostor, sem reter papéis, votos ou cartelas no estado após o fim. O resultado público expira para consulta e pode ser removido pelo anfitrião; pontos não são repetidos.
- `src/commands/economy.js` e ajuda: `!work`

<!-- /coderabbit-ai-generated:v1 --> deixa claro que o pagamento muda conforme a profissão, mantendo o valor padrão de 40 lâminas.
- `src/commands/groups.js`: `!warnings` consulta

<!-- /coderabbit-ai-generated:v1 --> o próprio usuário ou um único membro verificável do grupo; deixou de expor contagens de pessoas ausentes.
- `src/systems/guilds.js` e `src/database/store.js`: convites de guilda vencidos

<!-- /coderabbit-ai-generated:v1 --> são removidos em lotes de 100 durante novos convites, com índice de prazo e rollback junto da operação. Convites válidos são preservados.
- `src/core/whatsapp-result.js` e comandos administrativos:

<!-- /coderabbit-ai-generated:v1 --> sucesso e recusa exigem retorno booleano explícito; o status do perfil, cujo método não retorna confirmação, informa apenas a solicitação enviada. Testes usam cliente simulado.
- `src/database/validate-restore.js`: restauração verifica os gatilhos

<!-- /coderabbit-ai-generated:v1 --> de extrato, conquista e temporada com dados sintéticos revertidos na cópia. Backups com esses gatilhos adulterados são recusados antes de substituir o banco atual.
- `src/commands/relationships.js` e sistema de guildas:

<!-- /coderabbit-ai-generated:v1 --> <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8cfdb4fc50e1430eb3e696cc01e8d6b92c0e2d4d2628a7d4ab5b1f454c654112 -->

`!pedidos` inclui convites de guilda recebidos; `!recusarcla` permite recusá-los e o líder pode consultar e retirar os convites ativos da própria guilda.

<!-- /coderabbit-ai-generated:v1 --> Testes cobrem privacidade, paginação, expiração, novo convite e falha de banco.
- `src/systems/guilds.js` e `src/commands/guilds.js`: consulta do estado de expedição

<!-- /coderabbit-ai-generated:v1 --> e passagem de turno inativo após dois minutos; expedições antigas usam o prazo salvo para calcular a espera. Testes cobrem isolamento, privacidade, falha de gravação e resposta não confirmada.
- `src/core/group-notifications.js` e `src/index.js`:

<!-- /coderabbit-ai-generated:v1 --> eventos duplicados de entrada e saída são ignorados por dois minutos por conexão, com memória limitada. Testes cobrem grupos isolados, eventos simultâneos e encerramento na inicialização.
- `src/commands/owner-ops.js`: falhas em comunicados e limpeza em lotes

<!-- /coderabbit-ai-generated:v1 --> informam a possibilidade de efeito parcial, sem reproduzir erros internos do banco. `!totag` valida membros e oculta números protegidos no texto; `!add` distingue retornos conhecidos de resultados incertos. Testes usam clientes simulados.
- `src/systems/group-hangman.js` e `src/commands/group-hangman.js`:

<!-- /coderabbit-ai-generated:v1 --> forca cooperativa por turnos, com letras normalizadas, sessões persistentes, resultado recuperável e pontos na vitória apenas a quem contribuiu. Testes verificaram derrota, retomada e rollback.
- `src/core/moderation.js` e `src/commands/group-settings.js`:

<!-- /coderabbit-ai-generated:v1 --> o histórico registra pedidos de exclusão sem afirmar que chegaram a todos; registros antigos são exibidos com a ressalva de resultado não confirmado. A biblioteca instalada pode fazer apenas uma exclusão local.
- `src/systems/games.js` e `src/commands/games.js`: `!responder` sem nome do jogo é validado antes da consulta ao SQLite. A suíte completa passou com 317 testes.

<!-- /coderabbit-ai-generated:v1 -->
- `src/systems/group-memory.js` e `src/commands/group-memory.js`:

<!-- /coderabbit-ai-generated:v1 --> memória multiplayer com seis pares, turnos, recuperação de mesa e resultado, proteção de identidades e pontuação transacional ao final. Testes cobrem isolamento, reinício, cancelamento, falhas de gravação e resposta sem confirmação.
- `src/systems/reminders.js`: uma falha ao excluir o registro

<!-- /coderabbit-ai-generated:v1 --> depois do envio não é mais tratada como falha de transporte. Quando o banco aceita a retenção, o lembrete fica suspenso para decisão da pessoa; a janela em que o próprio banco não aceita a retenção continua sujeita a repetição.
- `src/core/rule-error.js`, sistemas econômicos e comandos relacionados:

<!-- /coderabbit-ai-generated:v1 --> erros de regras são distinguidos de falhas internas. Testes com falhas injetadas confirmaram rollback em recompensas e mercado, e mensagens de resultado incerto quando uma leitura falha depois de um depósito ou resgate já concluído. A suíte completa passou com 295 testes.
- `src/core/router.js`: a limpeza dos identificadores

<!-- /coderabbit-ai-generated:v1 --> de mensagens com mais de sete dias foi dividida em lotes de 500 com pausas entre lotes e interrupção quando a conexão termina. Testes cobrem limite temporal, limpeza de uma fila maior e parada antes do fechamento do banco.
- `src/database/store.js` e `src/commands/economy.js`: extrato privado registra até 100 alterações futuras de carteira e banco por pessoa, sem atribuir origens que o banco não conhece. `!limparextrato` remove somente os registros do próprio usuário no banco atual; saldos, backups e mensagens existentes permanecem. Testes cobrem transações, limite, privacidade, migração e cópias anteriores.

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

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
- `test/market-rollback.test.js`: falhas SQLite simuladas depois de operações parciais confirmam rollback de carteiras, inventário e custódia; a liquidação é recuperável uma única vez. Análise estática adicional de nomes indefinidos não encontrou outros casos.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->


<!-- /coderabbit-ai-generated:v1 -->
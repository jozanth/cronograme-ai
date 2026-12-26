# timer-sessao Specification

## Purpose

Oferecer um timer de estudo configurável por disciplina, com ciclos de foco e intervalo, alarmes sonoros, pausa de emergência e encerramento de sessão, permitindo montar uma sessão manual com uma ou mais disciplinas (com ou sem subtópicos) ou carregar os blocos de um dia da grade semanal.

## Requirements

### Requirement: Preset de timer por disciplina
Cada disciplina SHALL manter seu próprio preset de timer, com duração do foco (minutos), duração do intervalo (minutos) e quantidade de pausas por sessão. Ao preparar uma sessão manual, o formulário SHALL carregar o último preset da primeira disciplina selecionada.

#### Scenario: Exibir o último preset da primeira disciplina selecionada
- **WHEN** o usuário seleciona a disciplina A e depois a disciplina B para preparar uma sessão manual
- **THEN** o formulário exibe foco, intervalo e quantidade de pausas do último preset da disciplina A

#### Scenario: Presets independentes entre disciplinas
- **WHEN** o usuário ajusta e inicia uma sessão manual apenas da disciplina A e depois prepara uma sessão manual apenas da disciplina B
- **THEN** a disciplina B exibe o próprio último preset, sem herdar os valores usados em A

#### Scenario: Preset de disciplina sem uso anterior
- **WHEN** o usuário seleciona como primeira disciplina uma disciplina que nunca teve timer configurado
- **THEN** o formulário exibe valores padrão de foco, intervalo e quantidade de pausas em pt-BR

### Requirement: Atualização do preset ao iniciar sessão manual
O sistema SHALL permitir ajustar os valores do timer antes de iniciar uma sessão manual. Ao iniciar, o preset confirmado MUST ser salvo como o novo preset de todas as disciplinas participantes.

#### Scenario: Novo ajuste vira o preset das disciplinas participantes
- **WHEN** o usuário altera valores válidos do timer e inicia uma sessão manual com as disciplinas A e B
- **THEN** os valores usados passam a ser o preset exibido nas próximas sessões manuais de A e de B

### Requirement: Preset preservado no modo Dia da grade
No modo Dia da grade, a duração do foco MUST vir dos horários da grade e os presets das disciplinas MUST permanecer inalterados.

#### Scenario: Preset não é sobrescrito pelo modo Dia da grade
- **WHEN** o usuário inicia uma sessão pelo modo Dia da grade com blocos de disciplinas que possuem presets salvos
- **THEN** os presets dessas disciplinas permanecem com os valores anteriores para sessões manuais futuras

### Requirement: Validação da configuração do timer
No modo manual, o sistema MUST aceitar apenas foco e intervalo com duração inteira de pelo menos 1 minuto e quantidade de pausas inteira maior ou igual a zero. No modo Dia da grade, o intervalo MUST ter duração inteira de pelo menos 1 minuto. Valores inválidos MUST impedir o início da sessão com mensagem em pt-BR.

#### Scenario: Rejeitar duração inválida
- **WHEN** o usuário informa foco ou intervalo vazio, zero, negativo ou não inteiro no modo manual
- **THEN** o sistema não inicia a sessão e exibe mensagem de erro em pt-BR

#### Scenario: Rejeitar quantidade de pausas inválida
- **WHEN** o usuário informa quantidade de pausas negativa, fracionária ou não numérica
- **THEN** o sistema não inicia a sessão e exibe mensagem de erro em pt-BR

#### Scenario: Aceitar quantidade de pausas zero
- **WHEN** o usuário informa foco e intervalo válidos, quantidade de pausas igual a zero e exatamente uma disciplina selecionada
- **THEN** o sistema aceita a configuração e inicia a sessão

#### Scenario: Rejeitar intervalo inválido no modo Dia da grade
- **WHEN** o usuário informa intervalo vazio, zero, negativo ou não inteiro no modo Dia da grade
- **THEN** o sistema não inicia a sessão e exibe mensagem de erro em pt-BR

### Requirement: Seleção de disciplinas e subtópicos no modo manual
O sistema SHALL oferecer, no modo manual, apenas as disciplinas e os subtópicos do cronograma selecionado, permitindo selecionar uma ou mais disciplinas e manter o subtópico como opcional mesmo quando a disciplina possui subtópicos. A sessão MUST usar apenas disciplinas, subtópicos e presets pertencentes a esse cronograma, e tentar iniciar sem nenhuma disciplina selecionada MUST ser impedido com mensagem em pt-BR.

#### Scenario: Oferecer apenas disciplinas do cronograma selecionado
- **WHEN** o usuário prepara uma sessão de estudo no modo manual
- **THEN** as escolhas de disciplina e subtópico exibem apenas as disciplinas e os subtópicos cadastrados no cronograma selecionado

#### Scenario: Iniciar com várias disciplinas sem subtópicos
- **WHEN** o usuário seleciona duas ou mais disciplinas sem subtópicos do cronograma selecionado e inicia a sessão
- **THEN** a sessão é iniciada com blocos vinculados apenas às disciplinas selecionadas

#### Scenario: Incluir subtópico opcional
- **WHEN** o usuário seleciona uma disciplina do cronograma selecionado que possui subtópicos, escolhe um subtópico para ela e inicia a sessão
- **THEN** os blocos dessa disciplina são vinculados à disciplina e ao subtópico escolhidos

#### Scenario: Deixar disciplina com subtópicos sem subtópico
- **WHEN** o usuário seleciona uma disciplina do cronograma selecionado que possui subtópicos e não escolhe nenhum subtópico para ela
- **THEN** o sistema permite iniciar a sessão e os blocos dessa disciplina ficam vinculados apenas à disciplina

#### Scenario: Impedir início sem disciplina
- **WHEN** o usuário tenta iniciar uma sessão manual sem selecionar nenhuma disciplina
- **THEN** o sistema não inicia a sessão e solicita a escolha de pelo menos uma disciplina em pt-BR

### Requirement: Organização dos blocos no modo manual
No modo manual, o usuário SHALL escolher entre alternar entre as disciplinas selecionadas ou estudar uma disciplina por vez. Em ambas as organizações, todas as disciplinas selecionadas MUST aparecer em pelo menos um bloco de foco.

#### Scenario: Escolher a organização dos blocos
- **WHEN** o usuário seleciona duas ou mais disciplinas no modo manual
- **THEN** o formulário oferece as opções "Alternar entre disciplinas" e "Uma disciplina por vez"

### Requirement: Distribuição dos blocos do modo manual
Na alternância, os blocos MUST seguir a ordem escolhida em rodízio. Em uma disciplina por vez, os blocos MUST formar grupos contíguos na ordem escolhida, divididos o mais igualmente possível, com o resto distribuído às primeiras disciplinas. O sistema MUST impedir o início com mensagem em pt-BR quando houver menos blocos de foco que disciplinas selecionadas.

#### Scenario: Alternar entre disciplinas
- **WHEN** o usuário seleciona duas disciplinas na ordem A, B, define duas pausas e escolhe alternar entre disciplinas
- **THEN** os três blocos de foco são atribuídos, nesta ordem, a A, B e A

#### Scenario: Uma disciplina por vez
- **WHEN** o usuário seleciona duas disciplinas na ordem A, B, define três pausas e escolhe uma disciplina por vez
- **THEN** os quatro blocos de foco são atribuídos, nesta ordem, a A, A, B e B

#### Scenario: Impedir disciplinas sem bloco de foco
- **WHEN** o usuário seleciona duas disciplinas, define zero pausas (um bloco de foco) e tenta iniciar
- **THEN** o sistema não inicia a sessão e exibe mensagem em pt-BR orientando aumentar as pausas ou remover disciplinas

### Requirement: Modo Dia da grade
O sistema SHALL permitir selecionar um dia da semana para carregar como blocos de foco as entradas da grade daquele dia. Dia sem entradas MUST impedir o início, exibir estado vazio e orientar o cadastro de horários no Planejamento.

#### Scenario: Dia da grade sem entradas
- **WHEN** o usuário seleciona um dia da semana que não possui entradas na grade
- **THEN** o sistema exibe estado vazio, impede o início da sessão e orienta cadastrar horários no Planejamento

### Requirement: Blocos e pausas do dia da grade
As entradas da grade do dia selecionado MUST ser ordenadas pelo horário de início, e cada uma MUST originar um bloco com duração igual a `fim - início`, vinculado à disciplina e ao subtópico da entrada. A quantidade de pausas MUST ser igual à quantidade de blocos menos um, e o intervalo MUST usar o valor configurado no formulário.

#### Scenario: Carregar blocos de um dia da grade
- **WHEN** o usuário seleciona um dia da semana com entradas de 08:00 às 09:00 da disciplina A e de 10:00 às 10:30 da disciplina B
- **THEN** o sistema prepara dois blocos de foco, o primeiro de 60 minutos da disciplina A e o segundo de 30 minutos da disciplina B

#### Scenario: Ordenar entradas da grade pelo horário de início
- **WHEN** o dia selecionado possui entradas cadastradas fora de ordem de horário
- **THEN** os blocos são preparados em ordem crescente de horário de início

#### Scenario: Calcular pausas automáticas do dia da grade
- **WHEN** o dia selecionado possui três entradas na grade
- **THEN** o sistema prepara três blocos de foco e define automaticamente duas pausas entre eles

### Requirement: Preferência global de transição entre blocos
O sistema SHALL oferecer a preferência global `blockTransitionMode`, com os valores `manual` (padrão) e `automatic`, aplicada a todos os cronogramas. A preferência MUST ser visível e alterável na tela Estudar antes e durante uma sessão e MUST ser persistida localmente. Na primeira utilização e ao carregar dados persistidos sem essa preferência, o valor MUST ser `manual`.

#### Scenario: Preferência padrão Manual
- **WHEN** o usuário usa o app pela primeira vez ou carrega dados persistidos sem preferência de transição
- **THEN** o modo de transição exibido e aplicado é Manual

#### Scenario: Preferência compartilhada entre cronogramas
- **WHEN** o usuário altera a preferência de transição para Automático em um cronograma
- **THEN** todos os cronogramas passam a usar a transição Automático na próxima fronteira de bloco

#### Scenario: Alterar de Automático para Manual durante um bloco em contagem
- **WHEN** o usuário muda a preferência de Automático para Manual enquanto um bloco está em contagem
- **THEN** o bloco atual continua até terminar e, no término, a sessão entra em espera para iniciar o próximo bloco manualmente

#### Scenario: Alterar para Automático durante a espera manual
- **WHEN** a sessão está em espera com a ação para iniciar o próximo bloco e o usuário muda a preferência de Manual para Automático
- **THEN** a sessão continua em espera e o bloco pendente só começa quando o usuário aciona o botão de iniciar, passando as transições automáticas a valer a partir do término desse bloco

#### Scenario: Persistir a preferência de transição
- **WHEN** o usuário altera a preferência de transição e recarrega o app
- **THEN** a preferência escolhida permanece aplicada em todos os cronogramas

### Requirement: Proporção de blocos e intervalos
Uma sessão SHALL executar blocos de foco e intervalos conforme o plano confirmado, sempre iniciando e terminando em foco. No modo de montagem manual, `N` pausas MUST produzir `N` intervalos e `N + 1` blocos de foco; no modo Dia da grade, `K` entradas MUST produzir `K` blocos de foco e `K - 1` intervalos. O último bloco de foco MUST encerrar a sessão automaticamente ao terminar em qualquer modo de transição.

#### Scenario: Sessão manual sem pausas
- **WHEN** uma sessão manual é iniciada com quantidade de pausas igual a 0
- **THEN** executa um único bloco de foco e encerra ao final dele em qualquer modo de transição

### Requirement: Transição entre blocos
Ao finalizar um bloco que não seja o último bloco de foco, o próximo bloco MUST iniciar conforme a preferência global vigente: no modo de transição Manual, o sistema MUST aguardar ação do usuário; no modo de transição Automático, o próximo bloco MUST iniciar automaticamente sem espera.

#### Scenario: Sessão manual com duas pausas no modo de transição Manual
- **WHEN** uma sessão é iniciada pelo modo de montagem manual com quantidade de pausas igual a 2 e preferência de transição Manual
- **THEN** o plano executa foco, intervalo, foco, intervalo e foco; após cada bloco que não seja o último foco, o próximo só inicia quando o usuário acionar o início

#### Scenario: Sessão com transição Automático
- **WHEN** uma sessão com mais de um bloco é iniciada com preferência de transição Automático
- **THEN** ao terminar cada bloco que não seja o último foco, o próximo bloco (intervalo ou foco) inicia automaticamente, sem estado de espera

#### Scenario: Sessão pelo dia da grade no modo de transição Manual
- **WHEN** uma sessão é iniciada pelo modo Dia da grade com dois blocos e preferência de transição Manual
- **THEN** o primeiro bloco de foco aguarda ação do usuário para iniciar o intervalo, o intervalo aguarda ação do usuário para iniciar o segundo foco, e o segundo foco encerra a sessão ao final

#### Scenario: Sessão pelo dia da grade no modo de transição Automático
- **WHEN** uma sessão é iniciada pelo modo Dia da grade com dois blocos e preferência de transição Automático
- **THEN** o intervalo inicia automaticamente ao final do primeiro foco, o segundo foco inicia automaticamente ao final do intervalo e o segundo foco encerra a sessão ao final

### Requirement: Exibição da fase e do tempo restante
Durante a sessão ativa, o sistema SHALL exibir a disciplina e o subtópico do bloco atual ou do próximo bloco, a fase atual (foco, intervalo ou aguardando início enquanto houver espera pendente), a contagem regressiva no formato `HH:MM:SS` (horas:minutos:segundos) do bloco em andamento e o progresso de blocos de foco no formato "Bloco X de Y".

#### Scenario: Contagem regressiva do bloco em andamento
- **WHEN** um bloco de foco ou intervalo está em andamento
- **THEN** a contagem regressiva exibida no formato `HH:MM:SS` diminui a cada segundo até zerar

#### Scenario: Aguardar início do próximo bloco no modo Manual
- **WHEN** um bloco de foco ou intervalo termina com preferência de transição Manual, ainda há próximo bloco na sessão e não existe espera pendente
- **THEN** o sistema exibe estado de espera com indicação clara do próximo bloco e não inicia a contagem regressiva até o usuário confirmar o início

#### Scenario: Transição automática sem estado de espera
- **WHEN** um bloco termina com preferência de transição Automático e não há uma espera pendente iniciada no modo Manual
- **THEN** o próximo bloco inicia imediatamente e a tela exibe a fase em andamento, sem o estado "Aguardando"

#### Scenario: Indicar progresso de blocos
- **WHEN** a sessão com Y blocos de foco está em andamento ou aguardando o próximo bloco
- **THEN** o sistema indica qual bloco de foco está em curso (ou qual é o próximo) e o total de blocos da sessão

#### Scenario: Identificar disciplina e subtópico do bloco
- **WHEN** um bloco vinculado a uma disciplina com subtópico está em curso ou aguardando início
- **THEN** a tela exibe a disciplina e o subtópico daquele bloco

### Requirement: Alarme sonoro
O sistema SHALL emitir o som padrão `alarm_sound.mp3` ao final de cada bloco, tanto nos blocos de foco quanto nos intervalos, inclusive no último bloco de foco, nos modos de transição Manual e Automático. O alarme MUST tocar sem exigir interação no momento do término; se o áudio não puder ser reproduzido, o sistema SHALL manter a mudança de estado com aviso visual em pt-BR.

#### Scenario: Alarme ao finalizar bloco de foco com próximo intervalo no modo Manual
- **WHEN** um bloco de foco termina com preferência Manual e há um intervalo seguinte
- **THEN** o som `alarm_sound.mp3` toca e a sessão entra em estado de espera para iniciar o intervalo

#### Scenario: Alarme ao finalizar intervalo no modo Manual
- **WHEN** um bloco de intervalo termina com preferência Manual e há um próximo bloco de foco
- **THEN** o som `alarm_sound.mp3` toca e a sessão entra em estado de espera para iniciar o próximo bloco de foco

#### Scenario: Alarme com transição automática ao finalizar foco
- **WHEN** um bloco de foco termina com preferência Automático e não há espera pendente
- **THEN** o som `alarm_sound.mp3` toca e o intervalo seguinte inicia automaticamente

#### Scenario: Alarme com transição automática ao finalizar intervalo
- **WHEN** um bloco de intervalo termina com preferência Automático
- **THEN** o som `alarm_sound.mp3` toca e o próximo bloco de foco inicia automaticamente

#### Scenario: Alarme no fim da sessão
- **WHEN** o último bloco de foco termina em qualquer modo de transição
- **THEN** o som `alarm_sound.mp3` toca e a sessão é marcada como concluída

#### Scenario: Falha ao reproduzir o alarme
- **WHEN** o navegador bloqueia ou falha ao reproduzir `alarm_sound.mp3` no término de um bloco em qualquer modo de transição
- **THEN** o sistema exibe aviso visual em pt-BR e mantém a transição de estado do bloco

### Requirement: Início manual do próximo bloco no modo Manual
No modo de transição Manual, após o término de qualquer bloco que não seja o último bloco de foco, o sistema SHALL exigir que o usuário pressione um botão para iniciar o próximo bloco. O botão MUST indicar claramente se o próximo bloco é um intervalo ou um foco, e a contagem do próximo bloco só MUST começar após essa ação.

#### Scenario: Iniciar intervalo após bloco de foco
- **WHEN** um bloco de foco termina com preferência Manual e existe intervalo seguinte
- **THEN** o sistema exibe ação para iniciar o intervalo e só inicia a contagem do intervalo quando o usuário a aciona

#### Scenario: Iniciar foco após intervalo
- **WHEN** um intervalo termina com preferência Manual e existe próximo bloco de foco
- **THEN** o sistema exibe ação para iniciar o foco e só inicia a contagem do foco quando o usuário a aciona

#### Scenario: Parar o alarme ao iniciar o próximo bloco manualmente
- **WHEN** o alarme está tocando após o término de um bloco e o usuário aciona o botão para iniciar o próximo bloco
- **THEN** o alarme para imediatamente e a contagem do próximo bloco começa do zero

#### Scenario: Não contar tempo enquanto aguarda início
- **WHEN** a sessão está aguardando o usuário iniciar o próximo bloco
- **THEN** nenhum segundo do intervalo ou do próximo foco é contabilizado até o início confirmado

### Requirement: Transição automática sem ação do usuário
No modo de transição Automático, o sistema MUST iniciar o próximo bloco sem exigir ação do usuário, exceto quando houver uma espera pendente iniciada antes da troca para Automático durante a espera.

#### Scenario: Não exigir início manual no modo Automático
- **WHEN** um bloco termina com preferência Automático e não há espera pendente
- **THEN** o próximo bloco inicia sem ação do usuário e a tela não exibe botão para iniciar o próximo bloco

#### Scenario: Não exigir início após o último bloco
- **WHEN** o último bloco de foco termina em qualquer modo de transição
- **THEN** o sistema não exibe ação para iniciar próximo bloco e conclui a sessão

### Requirement: Pausa de emergência
Durante uma sessão ativa com contagem em andamento, o sistema SHALL oferecer um botão de pausa de emergência que congela o timer geral (fase atual e tempo restante) e, ao ser acionado novamente, retoma a contagem do mesmo ponto. O tempo em que o timer permanecer congelado MUST ser desconsiderado do tempo líquido estudado.

#### Scenario: Congelar o timer
- **WHEN** o usuário aciona a pausa de emergência durante um bloco em andamento
- **THEN** a contagem regressiva é interrompida e a interface indica que o timer está congelado

#### Scenario: Retomar o timer
- **WHEN** o usuário aciona novamente a pausa de emergência enquanto o timer está congelado
- **THEN** a contagem regressiva continua do tempo restante exato de onde parou, na mesma fase

#### Scenario: Tempo congelado não conta
- **WHEN** o timer permanece congelado pela pausa de emergência por qualquer período
- **THEN** esse período não é somado ao tempo líquido estudado da sessão

### Requirement: Pausa de emergência indisponível na espera
Enquanto a sessão estiver no estado de espera para iniciar o próximo bloco, inclusive quando a preferência tiver sido trocada para Automático durante a espera, a pausa de emergência MUST ficar indisponível.

#### Scenario: Pausa de emergência indisponível na espera do próximo bloco
- **WHEN** a sessão está aguardando o usuário iniciar o próximo bloco
- **THEN** o controle de pausa de emergência não fica disponível para ação

#### Scenario: Pausa de emergência indisponível após o fim
- **WHEN** a sessão é concluída ou encerrada
- **THEN** o botão de pausa de emergência não pode mais ser acionado

### Requirement: Encerramento da sessão
O sistema SHALL permitir ao usuário encerrar manualmente uma sessão ativa. Ao concluir o último bloco de foco, a sessão MUST ser encerrada automaticamente como concluída; ao encerramento manual, MUST ser marcada como interrompida. Em ambos os casos o timer para imediatamente. O alarme em reprodução MUST parar no encerramento manual e continuar na conclusão automática. A geração dos registros por bloco segue a capacidade de registro de horas.

#### Scenario: Conclusão automática
- **WHEN** o último bloco de foco do plano chega a zero sem encerramento manual
- **THEN** o timer para e a sessão é finalizada com status concluída

#### Scenario: Alarme mantido na conclusão automática
- **WHEN** o último bloco de foco termina e a sessão é concluída automaticamente
- **THEN** o alarme de término continua tocando

#### Scenario: Alarme parado no encerramento manual
- **WHEN** o usuário encerra manualmente a sessão enquanto o alarme de término de bloco está tocando
- **THEN** o alarme para imediatamente e a sessão é finalizada como interrompida

#### Scenario: Encerramento manual durante bloco de foco
- **WHEN** o usuário aciona o encerramento durante um bloco de foco ativo
- **THEN** o timer para imediatamente e a sessão é finalizada com status interrompida, com o foco parcial do bloco em curso contabilizado

#### Scenario: Encerramento manual durante intervalo
- **WHEN** o usuário aciona o encerramento durante um intervalo
- **THEN** o timer para imediatamente e a sessão é finalizada com status interrompida, sem registrar tempo de intervalo

#### Scenario: Encerramento manual enquanto aguarda próximo bloco
- **WHEN** o usuário aciona o encerramento enquanto a sessão aguarda o início do próximo bloco
- **THEN** o timer permanece parado e a sessão é finalizada com status interrompida, sem contabilizar tempo do bloco não iniciado

#### Scenario: Sessão encerrada não aceita novos controles
- **WHEN** a sessão já foi finalizada como concluída ou interrompida
- **THEN** não é possível retomar, pausar, iniciar próximo bloco ou encerrar essa sessão novamente

### Requirement: Recuperação de sessão ativa
Ao carregar o app com uma sessão ainda ativa persistida, o sistema MUST finalizá-la como sessão interrompida usando o último estado salvo, preservando os blocos já concluídos e contabilizando o foco parcial do bloco de foco em curso, sem duplicar registros.

#### Scenario: Recarregar durante um bloco de foco
- **WHEN** o app é recarregado com uma sessão ativa salva no meio de um bloco de foco
- **THEN** a sessão é finalizada como interrompida, os blocos concluídos permanecem registrados como concluídos e o bloco em curso gera um registro interrompido com o foco parcial salvo

#### Scenario: Recarregar durante um intervalo
- **WHEN** o app é recarregado com uma sessão ativa salva durante um intervalo
- **THEN** a sessão é finalizada como interrompida, os blocos concluídos permanecem registrados e nenhum registro adicional é criado para o intervalo

#### Scenario: Recarregar enquanto aguarda início do próximo bloco
- **WHEN** o app é recarregado com uma sessão ativa salva aguardando o usuário iniciar o próximo bloco, inclusive após trocar a preferência para Automático durante a espera
- **THEN** a preferência de transição é restaurada, a sessão é finalizada como interrompida, os blocos concluídos permanecem registrados e nenhum tempo do bloco não iniciado é contabilizado

#### Scenario: Recarregar novamente sem duplicar registros
- **WHEN** o app é recarregado mais de uma vez após a recuperação da sessão ativa
- **THEN** os registros dos blocos já recuperados não são criados novamente

### Requirement: Sessão vinculada ao cronograma
A sessão de estudo SHALL pertencer ao cronograma selecionado no momento em que foi iniciada. Disciplinas, subtópicos, blocos do dia da grade e presets MUST vir desse cronograma, e o vínculo MUST ser preservado enquanto a sessão estiver ativa e nos registros gerados.

#### Scenario: Iniciar sessão com dados do cronograma selecionado
- **WHEN** o usuário inicia uma sessão com um cronograma selecionado
- **THEN** a sessão usa apenas disciplinas, subtópicos e presets desse cronograma e fica vinculada a ele

#### Scenario: Presets independentes entre cronogramas
- **WHEN** disciplinas de mesmo nome em cronogramas diferentes possuem presets distintos
- **THEN** cada sessão exibe e usa o preset da disciplina do cronograma selecionado

#### Scenario: Blocos do dia da grade vêm do cronograma selecionado
- **WHEN** o usuário inicia uma sessão pelo modo Dia da grade com um cronograma selecionado
- **THEN** os blocos usam apenas as entradas da grade desse cronograma, com as disciplinas e os subtópicos dele

#### Scenario: Preservar vínculo ao navegar ao painel
- **WHEN** o usuário está com uma sessão ativa em um cronograma e navega ao painel
- **THEN** a sessão continua ativa, permanece vinculada ao mesmo cronograma e o painel indica esse cronograma como o da sessão ativa

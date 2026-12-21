# Spec Delta

## Purpose

Oferecer um timer de estudo configurável por disciplina, com ciclos de foco e intervalo, alarmes sonoros, pausa de emergência e encerramento de sessão, sempre vinculando a sessão à disciplina (e ao subtópico, quando houver) escolhida antes de iniciar.

## ADDED Requirements

### Requirement: Preset de timer por disciplina
Cada disciplina SHALL manter seu próprio preset de timer, composto por duração do foco (minutos), duração do intervalo (minutos) e quantidade de pausas por sessão. Ao preparar uma sessão, o formulário SHALL exibir o último preset configurado para aquela disciplina.

#### Scenario: Exibir o último preset da disciplina
- **WHEN** o usuário seleciona uma disciplina que já possui preset salvo para preparar uma sessão
- **THEN** o formulário exibe foco, intervalo e quantidade de pausas do último preset daquela disciplina

#### Scenario: Presets independentes entre disciplinas
- **WHEN** o usuário ajusta e inicia uma sessão da disciplina A e depois seleciona a disciplina B
- **THEN** a disciplina B exibe o próprio último preset, sem herdar os valores usados em A

#### Scenario: Novo ajuste vira o preset da disciplina
- **WHEN** o usuário altera valores válidos do timer e inicia a sessão daquela disciplina
- **THEN** os valores usados passam a ser o preset exibido nas próximas sessões da mesma disciplina

#### Scenario: Preset de disciplina sem uso anterior
- **WHEN** o usuário seleciona uma disciplina que nunca teve timer configurado
- **THEN** o formulário exibe valores padrão de foco, intervalo e quantidade de pausas em pt-BR

### Requirement: Validação da configuração do timer
O sistema MUST aceitar apenas foco e intervalo com duração inteira de pelo menos 1 minuto e quantidade de pausas inteira maior ou igual a zero. Valores inválidos MUST impedir o início da sessão com mensagem em pt-BR.

#### Scenario: Rejeitar duração inválida
- **WHEN** o usuário informa foco ou intervalo vazio, zero, negativo ou não inteiro
- **THEN** o sistema não inicia a sessão e exibe mensagem de erro em pt-BR

#### Scenario: Rejeitar quantidade de pausas inválida
- **WHEN** o usuário informa quantidade de pausas negativa, fracionária ou não numérica
- **THEN** o sistema não inicia a sessão e exibe mensagem de erro em pt-BR

#### Scenario: Aceitar quantidade de pausas zero
- **WHEN** o usuário informa foco e intervalo válidos e quantidade de pausas igual a zero
- **THEN** o sistema aceita a configuração e inicia a sessão

### Requirement: Seleção de disciplina e subtópico antes de iniciar
O sistema SHALL exigir a escolha de uma disciplina cadastrada antes de iniciar a sessão. Quando a disciplina escolhida possuir subtópicos, o sistema SHALL exigir também a escolha de um subtópico dela; quando não possuir, a sessão MUST ficar vinculada apenas à disciplina.

#### Scenario: Iniciar com disciplina sem subtópicos
- **WHEN** o usuário escolhe uma disciplina sem subtópicos e inicia a sessão
- **THEN** a sessão é iniciada vinculada apenas a essa disciplina

#### Scenario: Exigir subtópico quando a disciplina possui subtópicos
- **WHEN** o usuário escolhe uma disciplina com subtópicos e tenta iniciar sem selecionar um subtópico
- **THEN** o sistema não inicia a sessão e solicita a escolha de um subtópico em pt-BR

#### Scenario: Iniciar com subtópico escolhido
- **WHEN** o usuário escolhe uma disciplina com subtópicos, seleciona um subtópico e inicia a sessão
- **THEN** a sessão é iniciada vinculada à disciplina e ao subtópico escolhidos

#### Scenario: Impedir início sem disciplina
- **WHEN** o usuário tenta iniciar a sessão sem escolher uma disciplina
- **THEN** o sistema não inicia a sessão e solicita a escolha de uma disciplina em pt-BR

### Requirement: Sequência de foco e intervalos
Uma sessão SHALL executar blocos de foco e intervalos conforme a configuração confirmada: com N pausas, MUST ocorrer N intervalos e N + 1 blocos de foco, alternando foco e intervalo e iniciando pelo foco. A sessão termina automaticamente ao concluir o último bloco de foco.

#### Scenario: Sessão com duas pausas
- **WHEN** uma sessão é iniciada com quantidade de pausas igual a 2
- **THEN** executa, nesta ordem, foco, intervalo, foco, intervalo, foco, e encerra ao final do último foco

#### Scenario: Sessão sem pausas
- **WHEN** uma sessão é iniciada com quantidade de pausas igual a 0
- **THEN** executa um único bloco de foco e encerra ao final dele

#### Scenario: Sessão com uma pausa
- **WHEN** uma sessão é iniciada com quantidade de pausas igual a 1
- **THEN** executa foco, intervalo, foco, e encerra ao final do último foco

### Requirement: Exibição da fase e do tempo restante
Durante a sessão ativa, o sistema SHALL exibir a disciplina (e o subtópico, quando houver), a fase atual (foco ou intervalo), a contagem regressiva em minutos e segundos do bloco atual e o progresso de blocos de foco.

#### Scenario: Contagem regressiva do bloco
- **WHEN** um bloco de foco ou intervalo está em andamento
- **THEN** a contagem regressiva exibida diminui a cada segundo até zerar e então a fase transita automaticamente

#### Scenario: Indicar progresso de blocos
- **WHEN** a sessão com N + 1 blocos de foco está em andamento
- **THEN** o sistema indica qual bloco de foco está em curso e quantos existem no total

### Requirement: Alarme sonoro
O sistema SHALL emitir um alarme sonoro ao final de cada bloco, tanto nas viradas entre foco e intervalo quanto ao final do último bloco de foco, sem exigir interação do usuário no momento do toque.

#### Scenario: Alarme na virada de foco para intervalo
- **WHEN** um bloco de foco termina e ainda há intervalos ou focos restantes
- **THEN** o alarme toca e a sessão transita automaticamente para a próxima fase

#### Scenario: Alarme na virada de intervalo para foco
- **WHEN** um bloco de intervalo termina
- **THEN** o alarme toca e a sessão transita automaticamente para o próximo bloco de foco

#### Scenario: Alarme no fim da sessão
- **WHEN** o último bloco de foco termina
- **THEN** o alarme toca e a sessão é marcada como concluída

### Requirement: Pausa de emergência
Durante uma sessão ativa, o sistema SHALL oferecer um botão de pausa de emergência que congela o timer geral (fase atual e tempo restante) e, ao ser acionado novamente, retoma a contagem do mesmo ponto. O tempo em que o timer permanecer congelado MUST ser desconsiderado do tempo líquido estudado.

#### Scenario: Congelar o timer
- **WHEN** o usuário aciona a pausa de emergência durante um bloco ativo
- **THEN** a contagem regressiva é interrompida e a interface indica que o timer está congelado

#### Scenario: Retomar o timer
- **WHEN** o usuário aciona novamente a pausa de emergência enquanto o timer está congelado
- **THEN** a contagem regressiva continua do tempo restante exato de onde parou, na mesma fase

#### Scenario: Tempo congelado não conta
- **WHEN** o timer permanece congelado pela pausa de emergência por qualquer período
- **THEN** esse período não é somado ao tempo líquido estudado da sessão

#### Scenario: Pausa de emergência indisponível após o fim
- **WHEN** a sessão é concluída ou encerrada
- **THEN** o botão de pausa de emergência não pode mais ser acionado

### Requirement: Encerramento da sessão
O sistema SHALL permitir ao usuário encerrar manualmente uma sessão ativa. Ao concluir o último bloco de foco, a sessão MUST ser encerrada automaticamente como concluída; ao encerramento manual, MUST ser marcada como interrompida. Em ambos os casos o timer para imediatamente.

#### Scenario: Conclusão automática
- **WHEN** o último bloco de foco da sequência chega a zero sem encerramento manual
- **THEN** o timer para e a sessão é finalizada com status concluída

#### Scenario: Encerramento manual
- **WHEN** o usuário aciona o encerramento durante uma sessão ativa
- **THEN** o timer para imediatamente e a sessão é finalizada com status interrompida

#### Scenario: Sessão encerrada não aceita novos controles
- **WHEN** a sessão já foi finalizada como concluída ou interrompida
- **THEN** não é possível retomar, pausar ou encerrar essa sessão novamente

# Spec Delta

## ADDED Requirements

### Requirement: Sessão vinculada ao cronograma

A sessão de estudo SHALL pertencer ao cronograma selecionado no momento em que foi iniciada. Preset, disciplina e subtópico MUST vir desse cronograma, e o vínculo MUST ser preservado enquanto a sessão estiver ativa e no registro gerado.

#### Scenario: Iniciar sessão com dados do cronograma selecionado
- **WHEN** o usuário inicia uma sessão com um cronograma selecionado
- **THEN** a sessão usa apenas disciplinas, subtópicos e presets desse cronograma e fica vinculada a ele

#### Scenario: Presets independentes entre cronogramas
- **WHEN** disciplinas de mesmo nome em cronogramas diferentes possuem presets distintos
- **THEN** cada sessão exibe e usa o preset da disciplina do cronograma selecionado

#### Scenario: Preservar vínculo ao navegar ao painel
- **WHEN** o usuário está com uma sessão ativa em um cronograma e navega ao painel
- **THEN** a sessão continua ativa, permanece vinculada ao mesmo cronograma e o painel indica esse cronograma como o da sessão ativa

## MODIFIED Requirements

### Requirement: Seleção de disciplina e subtópico antes de iniciar
O sistema SHALL exigir a escolha de uma disciplina cadastrada no cronograma selecionado antes de iniciar a sessão. Quando a disciplina escolhida possuir subtópicos, o sistema SHALL exigir também a escolha de um subtópico dela; quando não possuir, a sessão MUST ficar vinculada apenas à disciplina.

#### Scenario: Iniciar com disciplina sem subtópicos
- **WHEN** o usuário escolhe uma disciplina sem subtópicos do cronograma selecionado e inicia a sessão
- **THEN** a sessão é iniciada vinculada apenas a essa disciplina

#### Scenario: Exigir subtópico quando a disciplina possui subtópicos
- **WHEN** o usuário escolhe uma disciplina com subtópicos do cronograma selecionado e tenta iniciar sem selecionar um subtópico
- **THEN** o sistema não inicia a sessão e solicita a escolha de um subtópico em pt-BR

#### Scenario: Iniciar com subtópico escolhido
- **WHEN** o usuário escolhe uma disciplina com subtópicos do cronograma selecionado, seleciona um subtópico e inicia a sessão
- **THEN** a sessão é iniciada vinculada à disciplina e ao subtópico escolhidos

#### Scenario: Impedir início sem disciplina
- **WHEN** o usuário tenta iniciar a sessão sem escolher uma disciplina
- **THEN** o sistema não inicia a sessão e solicita a escolha de uma disciplina em pt-BR

#### Scenario: Oferecer apenas disciplinas do cronograma selecionado
- **WHEN** o usuário prepara uma sessão de estudo
- **THEN** as escolhas de disciplina e subtópico exibem apenas as disciplinas e os subtópicos cadastrados no cronograma selecionado

# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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

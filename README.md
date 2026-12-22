# Cronograma de Estudos

Aplicação web local, em português do Brasil, para organizar estudos: planejamento
semanal com disciplinas e metas, timer de sessões com alarme e registro automático
das horas líquidas estudadas. Todos os dados ficam salvos apenas no navegador —
sem conta, sem servidor de dados e sem envio de informações a terceiros.

## Desenvolvimento

Requisitos: [Node.js](https://nodejs.org/) 22 ou superior (apenas para
desenvolvimento; para uso diário basta Docker, conforme a seção de execução).

```bash
# Instala as dependências
npm install

# Inicia o servidor de desenvolvimento (http://localhost:5173)
npm run dev

# Roda os testes automatizados
npm test

# Gera o build de produção em dist/
npm run build

# Serve o build de produção localmente (http://localhost:4173)
npm run preview
```

## Execução com Docker

Requisito: Docker com Docker Compose. Não é necessário ter Node.js instalado no host.

```bash
# Constrói a imagem e sobe o app em http://localhost:8080
docker compose up --build

# Em segundo plano
docker compose up -d --build

# Após alterações no código, reconstrua a imagem
docker compose up --build

# Encerra e remove o container
docker compose down
```

O `docker-compose.yml` define um único serviço (`app`) com a porta `8080:80`, sem
volumes e sem backend. O `Dockerfile` é multi-stage: compila os ativos estáticos
com Node.js e serve o resultado com Nginx, incluindo fallback de SPA para
`index.html`. O comando `docker compose config` permite conferir a configuração.

### Dados no navegador

Não há banco de dados nem volume do container: disciplinas, subtópicos, grade,
metas, presets, registros de sessão e a preferência de tema ficam no
`localStorage` do navegador. Por isso, os dados continuam disponíveis ao executar
`docker compose down` e `docker compose up` novamente no mesmo navegador, mas não
são compartilhados com outro navegador, dispositivo ou perfil. Recriar o container
não apaga os dados; limpá-los depende de limpar o armazenamento do navegador.

## Estrutura

- `src/domain/` — tipos e lógica de domínio (disciplinas, grade, metas, timer, alarme e registros).
- `src/state/` — store central (Context + reducer) com carga e persistência local.
- `src/components/` — componentes de interface no estilo TailAdmin (tema claro/escuro).
- `src/screens/` — telas Planejamento, Estudar e Registros.
- `src/` — tema e ponto de entrada da aplicação.
- `Dockerfile`, `nginx.conf` e `docker-compose.yml` — execução local via Docker.

## Dados e privacidade

Disciplinas, grade, metas, presets, registros de sessão e a preferência de tema
claro/escuro são persistidos no `localStorage` do navegador. Nada é enviado a
servidores externos: o app continua funcionando offline depois de carregado.

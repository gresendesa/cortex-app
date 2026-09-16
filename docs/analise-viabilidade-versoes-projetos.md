# Análise de viabilidade: versões de projetos flat e ctrl

Data da análise: 16 de setembro de 2026.

## Objetivo

Permitir que um projeto flat ou ctrl tenha versões nomeadas. O usuário escolhe a versão no editor; Salvar atualiza a versão escolhida; a URL identifica a versão. Nomes são únicos dentro do projeto. Somente o owner pode excluir versões.

Esta é uma análise de viabilidade para implementação futura. Nenhuma mudança funcional foi feita.

## Ambiente atual

- Em `../macrosoft-website/docker-compose.yml`, o serviço `rocket` é construído a partir de `../cortex-app`; o serviço `web` executa o backend Django com PostgreSQL. O Dockerfile do backend executa as migrações na inicialização.
- O frontend é React 16 com React Router 5. As rotas atuais são `/project/flat/:id` e `/project/:id` (`src/routes.js`). O servidor Express devolve `index.html` para URLs internas (`server.js`).
- O modelo `cortex.Project` guarda um único documento em `macro` e um campo `genjin` (`../macrosoft-website/webapp/cortex/models.py`). O endpoint `SaveProject` substitui `project.macro` inteiro (`../macrosoft-website/webapp/cortex/views.py`).
- Os editores flat (`src/PlainMacro.js`) e ctrl (`src/Macro.js`) chamam o mesmo fluxo de salvamento em `src/contexts/DataContext.js` e `src/server.js`.
- `ProjectSnapshot`, em `../macrosoft-website/webapp/agent_api/models.py`, registra revisões técnicas de mutações feitas pela API do agente. Não oferece versões nomeadas, editáveis e selecionáveis na interface.

## Viabilidade e desenho recomendado

É viável, com alterações coordenadas no frontend e no backend. Criar uma entidade `ProjectVersion` ligada a `Project`, contendo identificador estável, nome, documento da versão, revisão e datas de criação/alteração. A migração deve criar uma versão inicial para cada projeto existente, preservando o conteúdo atual.

Usar o identificador da versão na URL, por exemplo `/project/flat/123/v/456` e `/project/123/v/456`. O nome pode então ser alterado sem invalidar o link. As URLs atuais podem abrir a versão principal, preservando links já compartilhados. A versão aberta na URL deve determinar a leitura, o destino de Salvar, a compilação e a origem de Launch. A seleção deve ser local à navegação do usuário, sem trocar a versão aberta para outros colaboradores.

O backend deve oferecer operações para listar, criar, obter, renomear, salvar e excluir versões. Toda operação precisa conferir se a versão pertence ao projeto solicitado e aplicar a permissão correspondente. A regra de nome único deve ser imposta no PostgreSQL, com definição explícita para espaços e diferenças entre maiúsculas e minúsculas. O endpoint de exclusão deve conferir o owner (`project.dev`), independentemente do que a interface mostrar. É recomendável impedir a exclusão da última versão e definir o comportamento da versão principal quando excluída.

Para evitar perdas por duas abas ou colaboradores editando a mesma versão, Salvar deve exigir uma revisão esperada e retornar conflito quando ela tiver mudado. O frontend deve manter a revisão recebida, atualizar o estado somente após resposta bem-sucedida e tratar mudanças de versão com alterações ainda não salvas. O editor ctrl inicializa o estado a partir das propriedades apenas na montagem; a troca de URL exigirá recarregar esse estado ou remontar o editor com uma chave de versão. O editor flat também mantém estado local que precisa ser atualizado na troca.

## Integrações e riscos

O principal impacto está nos consumidores diretos de `project.macro`. `cortex/launcher.py` usa esse campo para compilação, importações e publicação; a API do agente também lê e altera o campo e calcula revisões próprias. É necessário estabelecer uma versão principal para compatibilidade com os consumidores atuais e centralizar como cada caminho resolve o documento correto. Alterar apenas o endpoint de Salvar deixaria compilação, importações ou agente operando sobre conteúdo diferente do exibido no editor.

`LastLaunch` hoje é associado ao projeto, e Launch publica no destino CloudScript definido pelo documento. Salvar versões separadas não torna a publicação isolada: publicar outra versão pode substituir o mesmo destino externo. Caso sejam desejadas implantações independentes, destinos de publicação também precisarão ser separados ou explicitamente escolhidos.

A lista de projetos, a duplicação, as referências públicas e as importações por nome também precisam de uma regra para escolher a versão principal. Uma URL de versão excluída deve apresentar erro claro, sem carregar silenciosamente outra versão.

## Decisões pendentes para a implementação

1. Definir se a versão inclui o documento inteiro, inclusive `genjin`, visibilidade pública e `csid`, ou apenas código. Recomenda-se versionar o documento inteiro e manter owner e colaboradores no projeto.
2. Definir qual versão os endpoints antigos, a API do agente, as importações e os links sem versão devem usar. Recomenda-se uma versão principal explícita.
3. Definir se Launch publica qualquer versão no destino atual do projeto ou se cada versão terá destino próprio.
4. Definir a política de nomes: normalização, unicidade sem distinguir maiúsculas/minúsculas e possibilidade de reutilizar nome após exclusão.
5. Definir a transição quando a versão principal é excluída e quando há alterações locais não salvas ao trocar de versão.

## Escopo estimado

Médio a alto: migração de dados, modelo e endpoints no backend, integração com compilação/publicação/API do agente, atualização dos dois editores e rotas, além de testes para permissões, concorrência e compatibilidade. Esta estimativa é qualitativa; a análise foi estática e não incluiu execução da aplicação.

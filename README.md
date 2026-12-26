# English Learning App (Vercel + Firebase)

Versão nova do English Learning App (o atual roda no Google Apps Script). Objetivo: **mais rápido e de custo zero**,
usando o plano gratuito do Firebase e da Vercel (Hobby). O Firebase está no plano Blaze (o Storage exige), mas o uso fica dentro das cotas gratuitas.

**1ª parte (dezembro/2026):** login com Google (só a conta da escola) + casos e cadeados.
As regras dos cadeados (pontos, dicas, erros) e a tela do caso são as mesmas do app atual.

**Depois da 1ª parte** o app ganhou, entre outros: turmas e alunos, questionários, TDAs (com anexos, grupo e reescrita), recuperações, ciclos de jogos,
degraus e Trilha Base, habilidades/fichas e Meu reforço, grupos, tarefas diárias, relatórios, Aluno Teste e virada de ano.
Cada área tem seu módulo em `api/_lib/` e seus testes em `tests/`; o manual do aluno é o `manual.html`.

## Como funciona

| Parte | Onde | O quê |
|---|---|---|
| Páginas | Vercel (arquivos estáticos) | `index.html` (missões), `caso.html` (o caso), `professor.html` (importar e abrir casos) |
| Servidor | Vercel, função `api/app.js` (região São Paulo) | Confere o login, corrige os cadeados (o aluno nunca recebe as respostas) e grava no banco |
| Banco | Firestore (São Paulo) | Coleções `casos` e `jogadas` (1ª parte) e as das demais áreas (`alunos`, `turmas`, `questionarios`, `respostas`, `ciclos`, `exercicios`...; veja o cabeçalho de cada `api/_lib/*.js`). O navegador **não** acessa o banco direto (`firestore.rules` bloqueia tudo) |
| Anexos das TDAs | Firebase Storage | Até 3 arquivos por trabalho. O navegador só **cria** arquivos na própria pasta (`storage.rules`); o servidor confere e guarda a lista |
| Login | Firebase Authentication | Google. O servidor só aceita os domínios de `DOMINIOS_ALUNOS` e os e-mails de `PROFESSORES` |

- `api/_lib/regras.js` — regras copiadas do `Casos.gs` do app atual (gerado por script; não editar à mão).
- `src/motor.js` — tela do caso copiada do `CasoMotor.html` do app atual.

## Leituras do Firestore (consumo e caches)

O plano gratuito dá 50 mil leituras por dia. Cada documento lido conta como 1 leitura, então telas que listam coleções inteiras
(alunos, casos, exercícios) são as que mais pesam. Para manter o consumo baixo, o servidor usa caches **na memória de cada instância** da Vercel:

| O quê | Onde | Validade |
|---|---|---|
| Lista de alunos (`alunosCompactos`) | `api/_lib/base.js` | 5 min; esquecida ao importar, editar, excluir ou trocar aluno de turma e ao recalcular níveis |
| Alunos de uma turma (`alunosDaTurmaCompactos`) | `api/_lib/base.js` | usa a lista acima se já estiver em memória; senão lê só a turma |
| Lista de casos e casos por série | `api/_lib/casos.js` | 60 s |
| Exercícios liberados (banco do Meu reforço) | `api/_lib/fichas.js` | 2 min; esquecida ao liberar, ocultar ou excluir exercícios |
| Questionários do perfil/mapa de dificuldades | `api/_lib/dificuldades.js` | 60 s |
| Listas e resultados do professor (questionários, TDAs, relatórios, casos) | `api/_lib/*.js` | 5 min |

- `umaVez(chave, produzir)` (em `base.js`): quando a tela dispara vários pedidos ao mesmo tempo, todos dividem a mesma leitura em vez de cada um ler o banco.
- A média/nível de cada aluno fica em `alunos/{email}.resumoNivel` (atualizada junto com as respostas), para não reler todas as `respostas`.
- Nos testes (`GCLOUD_PROJECT=demo-english-app`) os caches ficam desligados.
- Limite conhecido: como o cache é por instância, uma instância nova (ou o fim da validade) repete a leitura uma vez. Medido com o Query Insights
  (Google Cloud › Firestore › Insights da consulta): uma abertura de tela leu ~870 documentos com 1 instância (antes: ~3.700); com 2 instâncias, ~1.900.
  Se o uso crescer, o próximo passo seria guardar a lista de alunos/casos num documento compartilhado do Firestore.
- Ao criar uma tela ou relatório novo, use `alunosCompactos()` em vez de `db().collection('alunos').get()`.

## No computador (sem conta nenhuma)

Precisa de Node e Java (para os emuladores do Firebase).

```
npm install
npm run dev     # abre o app com o Firebase de mentira (contas falsas: professor@escola.test, qualquer-nome@escola.test)
npm test        # testes do servidor no banco de mentira
```

## Publicar

1. Criar o projeto no Firebase, ligar o login com Google e o Firestore (São Paulo), e preencher `src/firebase-config.js`.
2. Na Vercel, criar as variáveis de `.env.example` (a chave da conta de serviço **só** lá, nunca no GitHub).
3. Autorizar o domínio da Vercel em Firebase › Authentication › Configurações › Domínios autorizados.
4. Anexos: em Firebase › Storage, ligar o Storage (pede o plano Blaze) e, na aba Regras, colar o conteúdo de `storage.rules` e publicar. O bucket padrão é `<projeto>.firebasestorage.app` (ou a variável `FIREBASE_STORAGE_BUCKET` na Vercel).

## Licença

Copyright (c) 2026 Lindomar Andrade Gertrudes. Todos os direitos reservados. Veja [LICENSE](LICENSE).


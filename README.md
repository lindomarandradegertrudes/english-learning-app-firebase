# English Learning App (Vercel + Firebase)

Versão nova do English Learning App (o atual roda no Google Apps Script). Objetivo: **mais rápido e de custo zero**,
usando o plano gratuito do Firebase (Spark) e da Vercel (Hobby).

**1ª parte (dezembro/2026):** login com Google (só a conta da escola) + casos e cadeados.
As regras dos cadeados (pontos, dicas, erros) e a tela do caso são as mesmas do app atual.

## Como funciona

| Parte | Onde | O quê |
|---|---|---|
| Páginas | Vercel (arquivos estáticos) | `index.html` (missões), `caso.html` (o caso), `professor.html` (importar e abrir casos) |
| Servidor | Vercel, função `api/app.js` (região São Paulo) | Confere o login, corrige os cadeados (o aluno nunca recebe as respostas) e grava no banco |
| Banco | Firestore (São Paulo) | Coleções `casos` e `jogadas`. O navegador **não** acessa o banco direto (`firestore.rules` bloqueia tudo) |
| Anexos das TDAs | Firebase Storage | Até 3 arquivos por trabalho. O navegador só **cria** arquivos na própria pasta (`storage.rules`); o servidor confere e guarda a lista |
| Login | Firebase Authentication | Google. O servidor só aceita os domínios de `DOMINIOS_ALUNOS` e os e-mails de `PROFESSORES` |

- `api/_lib/regras.js` — regras copiadas do `Casos.gs` do app atual (gerado por script; não editar à mão).
- `src/motor.js` — tela do caso copiada do `CasoMotor.html` do app atual.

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

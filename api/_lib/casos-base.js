/**
 * Trilha Base · Detective Academy (reposição de aprendizagem), comum ao 6º–9º ano. Não vale nota.
 * Conteúdo gerado do app atual (CasosBase.gs): MISSION 0 "How to Play" (tutorial) + 8 missões com 3 degraus (★ ★★ ★★★).
 * Carregado pelo botão "Carregar Trilha Base" (profCarregarTrilhaBase); carregar de novo atualiza e mantém a situação.
 */
export const CASOS_BASE = [
 {
  "id": "b0-tutorial",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "tutorial",
  "ordem": 0,
  "tema": "How to play",
  "mes": "2026-10",
  "numero": "#00",
  "titulo": "How to Play",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Welcome, [[trainee|aprendiz]]! Let's learn the game."
  },
  "evidencias": [
   {
    "id": "A",
    "aba": "A · Clue",
    "blocos": [
     {
      "tipo": "itens",
      "itens": [
       [
        "🐶",
        "This is Rex. Rex is a [[dog|cachorro]]."
       ]
      ]
     }
    ]
   }
  ],
  "travas": [
   {
    "titulo": "Find Rex",
    "tipo": "Click",
    "onomatopeia": "YES!",
    "passos": [
     [
      "👆",
      "Click the dog.",
      "Clique no cachorro."
     ]
    ],
    "dicas": [
     "Rex is a dog: 🐶"
    ],
    "partes": [
     {
      "tipo": "escolha",
      "estilo": "figuras",
      "opcoes": [
       {
        "emoji": "🐱",
        "texto": "cat"
       },
       {
        "emoji": "🐶",
        "texto": "dog"
       }
      ],
      "resposta": 1,
      "feedback": {
       "0": "This is a cat. Rex is a dog!"
      }
     }
    ],
    "solucao": "Rex is a **dog**! 🐶",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "tutorial"
     }
    ]
   },
   {
    "titulo": "Build the sentence",
    "tipo": "Blocks",
    "onomatopeia": "CLICK!",
    "passos": [
     [
      "🧩",
      "Complete the sentence.",
      "Toque no bloco certo para completar a frase."
     ]
    ],
    "dicas": [
     "One dog → ==is==."
    ],
    "partes": [
     {
      "tipo": "montar",
      "figura": "🐶",
      "frase": "Rex ___ a dog.",
      "blocos": [
       "are",
       "is"
      ],
      "resposta": [
       [
        "is"
       ]
      ],
      "feedback": {
       "are": "One dog → IS."
      }
     }
    ],
    "solucao": "Rex **is** a dog.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "tutorial"
     }
    ]
   }
  ],
  "tutorial": [
   {
    "alvo": "#abertura",
    "texto": "Oi! Este é o **Coach Max**. Ele conta a missão no balão. Vamos aprender a jogar?",
    "botao": "Vamos!"
   },
   {
    "alvo": "#tabs",
    "texto": "Aqui ficam as **PISTAS** (evidence). Clique na pista **A** para ler.",
    "esperar": "[data-tab]"
   },
   {
    "alvo": "#evidence .g",
    "texto": "Palavras sublinhadas têm tradução. Toque em **dog**.",
    "esperar": ".g"
   },
   {
    "alvo": "#passos",
    "texto": "Este é o **COMANDO**, em inglês. Se não entender, toque em **? Ajuda em português**.",
    "esperar": "[data-ajuda]"
   },
   {
    "alvo": "#partes",
    "texto": "Agora faça o que o comando pede: **clique no cachorro**.",
    "esperar": ".choice"
   },
   {
    "alvo": "#conferir",
    "texto": "Clique em **CHECK!** para tentar abrir o cadeado.",
    "esperar": "#conferir"
   },
   {
    "alvo": "#proximo",
    "texto": "Cadeado aberto! 🎉 Clique em **NEXT LOCK**.",
    "esperar": "#proximo",
    "alt": {
     "alvo": "#partes",
     "texto": "Ops! Escolha outra figura e clique em **CHECK!** de novo."
    }
   },
   {
    "alvo": "#partes",
    "texto": "Toque no **bloco** certo para colocar na frase. Para tirar, toque no espaço.",
    "esperar": ".tile"
   },
   {
    "alvo": "#dica",
    "texto": "Ficou em dúvida? **HINT** dá uma dica. Nas missões, cada dica custa 5 pontos.",
    "botao": "Entendi"
   },
   {
    "alvo": "#conferir",
    "texto": "Agora clique em **CHECK!**",
    "esperar": "#conferir"
   },
   {
    "alvo": "#proximo",
    "texto": "Muito bem! Clique para **fechar o caso**.",
    "esperar": "#proximo",
    "alt": {
     "alvo": "#partes",
     "texto": "Quase! Toque no espaço para tirar o bloco, escolha o outro e clique em **CHECK!**"
    }
   },
   {
    "alvo": "#desk",
    "texto": "Pronto, agente! Você já sabe jogar. 🕵️ Agora é com você!",
    "botao": "Fechar"
   }
  ],
  "final": null
 },
 {
  "id": "b1-familia-d1",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "familia-1",
  "ordem": 1,
  "tema": "Family & people",
  "degrau": 1,
  "mes": "2026-10",
  "numero": "#01",
  "titulo": "The Family Photo",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! Ben has a [[family photo|foto da família]]. Help him!"
  },
  "evidencias": [],
  "travas": [
   {
    "titulo": "Who is who?",
    "tipo": "Pictures",
    "onomatopeia": "YES!",
    "passos": [
     [
      "👆",
      "Click the right word.",
      "Para cada figura, clique na palavra certa."
     ]
    ],
    "dicas": [
     "👩 = mãe = ==mother== · 👨 = pai = ==father==",
     "👧 = irmã = ==sister== · 👦 = irmão = ==brother=="
    ],
    "partes": [
     {
      "tipo": "escolha",
      "figura": "👩",
      "estilo": "pilulas",
      "opcoes": [
       "mother",
       "father"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "figura": "👨",
      "estilo": "pilulas",
      "opcoes": [
       "sister",
       "father"
      ],
      "resposta": 1
     },
     {
      "tipo": "escolha",
      "figura": "👧",
      "estilo": "pilulas",
      "opcoes": [
       "sister",
       "brother"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "figura": "👦",
      "estilo": "pilulas",
      "opcoes": [
       "mother",
       "brother"
      ],
      "resposta": 1
     }
    ],
    "solucao": "👩 mother · 👨 father · 👧 sister · 👦 brother",
    "etiquetas": [
     {
      "codigo": "BASE-F",
      "foco": "vocabulário: família"
     }
    ]
   },
   {
    "titulo": "Listen and click",
    "tipo": "Listening",
    "onomatopeia": "BOOM!",
    "passos": [
     [
      "🎧",
      "Listen.",
      "Ouça o áudio. Pode repetir quantas vezes quiser."
     ],
     [
      "👆",
      "Click the picture.",
      "Clique na figura que você ouviu."
     ]
    ],
    "dicas": [
     "==sister== = 👧 · ==father== = 👨",
     "Toque em 📄 TEXT para ler o que ele disse."
    ],
    "partes": [
     {
      "tipo": "audio",
      "fala": "This is my sister.",
      "velocidade": 0.8
     },
     {
      "tipo": "escolha",
      "estilo": "figuras",
      "opcoes": [
       {
        "emoji": "👦"
       },
       {
        "emoji": "👧"
       }
      ],
      "resposta": 1
     },
     {
      "tipo": "audio",
      "fala": "This is my father.",
      "velocidade": 0.8
     },
     {
      "tipo": "escolha",
      "estilo": "figuras",
      "opcoes": [
       {
        "emoji": "👨"
       },
       {
        "emoji": "👩"
       }
      ],
      "resposta": 0
     }
    ],
    "solucao": "\"This is my **sister**.\" 👧 · \"This is my **father**.\" 👨",
    "etiquetas": [
     {
      "codigo": "BASE-F",
      "foco": "compreensão oral: família"
     }
    ]
   },
   {
    "titulo": "Is or are?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete with IS or ARE.",
      "Complete com IS (uma pessoa) ou ARE (duas ou mais pessoas)."
     ]
    ],
    "dicas": [
     "==is== = 1 pessoa (she, he) · ==are== = 2 ou mais (they)",
     "She → **is** · They → **are**"
    ],
    "partes": [
     {
      "tipo": "montar",
      "figura": "👩",
      "frase": "She ___ my mother.",
      "blocos": [
       "is",
       "are"
      ],
      "resposta": [
       [
        "is"
       ]
      ],
      "feedback": {
       "are": "She = 1 person → IS."
      }
     },
     {
      "tipo": "montar",
      "figura": "👦👦",
      "frase": "They ___ my brothers.",
      "blocos": [
       "is",
       "are"
      ],
      "resposta": [
       [
        "are"
       ]
      ],
      "feedback": {
       "is": "They = 2 people → ARE."
      }
     }
    ],
    "solucao": "She **is** my mother. They **are** my brothers.",
    "etiquetas": [
     {
      "codigo": "BASE-F",
      "foco": "verbo to be (is/are)"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your family",
   "personagem": "max",
   "inicio": "This is my ",
   "tarefa": "apresentar uma pessoa da família em inglês (This is my…).",
   "foco": "família + to be",
   "passos": [
    [
     "✍️",
     "Write about your family.",
     "Escreva quem é uma pessoa da sua família. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: This is my…",
     "Comece com \"This is my…\" (Esta é minha…). Ex.: This is my mother, Ana."
    ]
   ]
  }
 },
 {
  "id": "b1-familia-d2",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "familia-1",
  "ordem": 1,
  "tema": "Family & people",
  "degrau": 2,
  "mes": "2026-10",
  "numero": "#01",
  "titulo": "The Family Photo",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! Ben has a [[family photo|foto da família]]. Read the clues. Help him!"
  },
  "evidencias": [
   {
    "id": "A",
    "aba": "A · Photo",
    "blocos": [
     {
      "tipo": "meta",
      "texto": "Ben's family photo"
     },
     {
      "tipo": "fichas",
      "fichas": [
       {
        "personagem": "tom",
        "nome": "TOM",
        "linhas": []
       },
       {
        "personagem": "rosa",
        "nome": "ROSA",
        "linhas": []
       },
       {
        "personagem": "lucy",
        "nome": "LUCY",
        "linhas": []
       },
       {
        "personagem": "ben",
        "nome": "BEN",
        "linhas": []
       }
      ]
     }
    ]
   },
   {
    "id": "B",
    "aba": "B · Ben's message",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "perfil",
      "personagem": "ben",
      "nome": "Ben",
      "meta": "message"
     },
     {
      "tipo": "post",
      "texto": "Hi! I'm Ben. I'm 12. This is my family. My [[father|pai]] is Tom. My [[mother|mãe]] is Rosa. Lucy is my [[sister|irmã]]."
     }
    ]
   },
   {
    "id": "C",
    "aba": "C · Audio",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "audio",
      "personagem": "lucy",
      "nome": "Lucy",
      "meta": "voice message · 0:05",
      "velocidade": 0.8,
      "fala": "Hi! I'm Lucy. I'm nine. My [[brother|irmão]] is Ben."
     }
    ]
   }
  ],
  "travas": [
   {
    "titulo": "Read and listen",
    "tipo": "Evidence",
    "onomatopeia": "YES!",
    "passos": [
     [
      "👀",
      "Read message B.",
      "Leia a mensagem do Ben (pista B)."
     ],
     [
      "🎧",
      "Listen to audio C.",
      "Ouça o áudio da Lucy (pista C)."
     ],
     [
      "👆",
      "Choose the answers.",
      "Escolha as respostas."
     ]
    ],
    "dicas": [
     "Ben says: \"My ==mother== is Rosa.\"",
     "Lucy says: \"I'm ==nine==.\" nine = 9"
    ],
    "partes": [
     {
      "tipo": "escolha",
      "pergunta": "Who is Rosa?",
      "opcoes": [
       "Ben's mother",
       "Ben's sister",
       "Ben's friend"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "pergunta": "How old is Lucy?",
      "opcoes": [
       "9",
       "12",
       "40"
      ],
      "resposta": 0,
      "feedback": {
       "1": "Ben is 12. Listen to Lucy!"
      }
     }
    ],
    "solucao": "Rosa is **Ben's mother**. Lucy is **9**.",
    "etiquetas": [
     {
      "codigo": "BASE-F",
      "foco": "localizar informação"
     },
     {
      "codigo": "BASE-F",
      "foco": "compreensão oral: idade"
     }
    ]
   },
   {
    "titulo": "Am, is or are?",
    "tipo": "Blocks",
    "onomatopeia": "BOOM!",
    "passos": [
     [
      "🧩",
      "Complete the sentences.",
      "Complete com AM (I), IS (he/she/um nome) ou ARE (they/dois nomes)."
     ]
    ],
    "dicas": [
     "I → ==am== · he/she → ==is== · they → ==are==",
     "Tom and Rosa = they → **are**"
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "I ___ Ben.",
      "blocos": [
       "am",
       "is",
       "are"
      ],
      "resposta": [
       [
        "am"
       ]
      ],
      "feedback": {
       "is": "With I → AM.",
       "are": "With I → AM."
      }
     },
     {
      "tipo": "montar",
      "frase": "Lucy ___ nine.",
      "blocos": [
       "am",
       "is",
       "are"
      ],
      "resposta": [
       [
        "is"
       ]
      ],
      "feedback": {
       "am": "Lucy = she → IS.",
       "are": "Lucy = she → IS."
      }
     },
     {
      "tipo": "montar",
      "frase": "Tom and Rosa ___ my parents.",
      "blocos": [
       "am",
       "is",
       "are"
      ],
      "resposta": [
       [
        "are"
       ]
      ],
      "feedback": {
       "am": "Tom and Rosa = they → ARE.",
       "is": "Tom and Rosa = they → ARE."
      }
     }
    ],
    "solucao": "I **am** Ben. Lucy **is** nine. Tom and Rosa **are** my parents.",
    "etiquetas": [
     {
      "codigo": "BASE-F",
      "foco": "verbo to be (am/is/are)"
     }
    ]
   },
   {
    "titulo": "His or her?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Choose HIS or HER.",
      "Escolha HIS (dele, de um menino) ou HER (dela, de uma menina)."
     ]
    ],
    "dicas": [
     "==his== = dele (boy) · ==her== = dela (girl)",
     "Lucy is a girl → **her** brother."
    ],
    "partes": [
     {
      "tipo": "montar",
      "figura": "👧",
      "frase": "This is Lucy. ___ brother is Ben.",
      "blocos": [
       "Her",
       "His",
       "My"
      ],
      "resposta": [
       [
        "Her"
       ]
      ],
      "feedback": {
       "his": "Lucy is a girl → HER.",
       "my": "We are talking about Lucy → HER."
      }
     },
     {
      "tipo": "montar",
      "figura": "👦",
      "frase": "This is Ben. ___ sister is Lucy.",
      "blocos": [
       "Her",
       "His",
       "Your"
      ],
      "resposta": [
       [
        "His"
       ]
      ],
      "feedback": {
       "her": "Ben is a boy → HIS.",
       "your": "We are talking about Ben → HIS."
      }
     }
    ],
    "solucao": "**Her** brother is Ben. **His** sister is Lucy.",
    "etiquetas": [
     {
      "codigo": "BASE-F",
      "foco": "possessivos (his/her)"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your family",
   "personagem": "max",
   "inicio": "My ",
   "tarefa": "escrever uma frase sobre alguém da família com nome e idade.",
   "foco": "família + to be",
   "passos": [
    [
     "✍️",
     "Write about your family.",
     "Escreva uma frase sobre alguém da sua família. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: My sister is…",
     "Ex.: My sister is Ana. She is 10."
    ]
   ]
  }
 },
 {
  "id": "b1-familia-d3",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "familia-1",
  "ordem": 1,
  "tema": "Family & people",
  "degrau": 3,
  "mes": "2026-10",
  "numero": "#01",
  "titulo": "The Family Photo",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! We [[found|encontramos]] a family photo. Whose photo is it? Check the clues!"
  },
  "evidencias": [
   {
    "id": "A",
    "aba": "A · Photo",
    "blocos": [
     {
      "tipo": "meta",
      "texto": "Found in the school library"
     },
     {
      "tipo": "itens",
      "itens": [
       [
        "👨",
        "a man with [[glasses|óculos]]"
       ],
       [
        "👩",
        "a woman"
       ],
       [
        "👧🐶",
        "a girl with a dog"
       ],
       [
        "👦",
        "a boy"
       ]
      ]
     }
    ]
   },
   {
    "id": "B",
    "aba": "B · Students",
    "blocos": [
     {
      "tipo": "fichas",
      "fichas": [
       {
        "personagem": "ben",
        "nome": "BEN",
        "linhas": [
         "I have one sister.",
         "We have a dog, Max."
        ]
       },
       {
        "personagem": "sam",
        "nome": "SAM",
        "linhas": [
         "I have two brothers.",
         "I don't have a [[pet|animal de estimação]]."
        ]
       },
       {
        "personagem": "mia",
        "nome": "MIA",
        "linhas": [
         "I have a brother.",
         "My father doesn't have glasses."
        ]
       }
      ]
     }
    ]
   },
   {
    "id": "C",
    "aba": "C · Audio",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "audio",
      "personagem": "rosa",
      "nome": "Rosa · Ben's mother",
      "meta": "voice message · 0:09",
      "velocidade": 0.85,
      "fala": "Hello! I'm Rosa, Ben's mother. I think the photo is ours! My [[husband|marido]], Tom, has glasses. My [[daughter|filha]], Lucy, loves our dog."
     }
    ]
   }
  ],
  "travas": [
   {
    "titulo": "Whose photo?",
    "tipo": "Evidence",
    "onomatopeia": "GOTCHA!",
    "passos": [
     [
      "🔎",
      "Compare A and B.",
      "Compare a foto (A) com as fichas dos alunos (B)."
     ],
     [
      "👆",
      "Click the owner.",
      "Clique no dono da foto."
     ]
    ],
    "dicas": [
     "The photo has ==one girl==, ==one boy== and ==a dog==.",
     "Sam has no pet. Mia's father has no glasses."
    ],
    "partes": [
     {
      "tipo": "escolha",
      "estilo": "pessoas",
      "opcoes": [
       {
        "personagem": "ben",
        "texto": "BEN"
       },
       {
        "personagem": "sam",
        "texto": "SAM"
       },
       {
        "personagem": "mia",
        "texto": "MIA"
       }
      ],
      "resposta": 0,
      "feedback": {
       "1": "Sam has two brothers and no pet. Look at the photo again.",
       "2": "Mia's father doesn't have glasses. The man in the photo has glasses."
      }
     }
    ],
    "solucao": "It's **Ben's** photo: one sister and a dog!",
    "etiquetas": [
     {
      "codigo": "BASE-F",
      "foco": "cruzar informações"
     }
    ]
   },
   {
    "titulo": "Rosa's message",
    "tipo": "Listening",
    "onomatopeia": "YES!",
    "passos": [
     [
      "🎧",
      "Listen to audio C.",
      "Ouça o áudio da Rosa (pista C)."
     ],
     [
      "👆",
      "Answer the questions.",
      "Responda às duas perguntas."
     ]
    ],
    "dicas": [
     "Listen for ==glasses== and ==dog==.",
     "Rosa says: \"Tom has glasses. Lucy loves our dog.\""
    ],
    "partes": [
     {
      "tipo": "audio",
      "evidencia": "C"
     },
     {
      "tipo": "escolha",
      "pergunta": "Who has glasses?",
      "opcoes": [
       "Tom",
       "Lucy",
       "Ben"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "pergunta": "Who loves the dog?",
      "opcoes": [
       "Rosa",
       "Lucy",
       "Tom"
      ],
      "resposta": 1
     }
    ],
    "solucao": "**Tom** has glasses. **Lucy** loves the dog.",
    "etiquetas": [
     {
      "codigo": "BASE-F",
      "foco": "compreensão oral: família"
     }
    ]
   },
   {
    "titulo": "His, her or their?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentences.",
      "Complete com HIS (dele), HER (dela) ou THEIR (deles)."
     ]
    ],
    "dicas": [
     "==his== = dele · ==her== = dela · ==their== = deles",
     "Tom and Rosa = they → **their** children."
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "Ben loves ___ sister.",
      "blocos": [
       "his",
       "her",
       "their"
      ],
      "resposta": [
       [
        "his"
       ]
      ],
      "feedback": {
       "her": "Ben is a boy → HIS.",
       "their": "Ben is one boy → HIS."
      }
     },
     {
      "tipo": "montar",
      "frase": "Lucy loves ___ dog.",
      "blocos": [
       "his",
       "her",
       "their"
      ],
      "resposta": [
       [
        "her"
       ]
      ],
      "feedback": {
       "his": "Lucy is a girl → HER.",
       "their": "Lucy is one girl → HER."
      }
     },
     {
      "tipo": "montar",
      "frase": "Tom and Rosa love ___ children.",
      "blocos": [
       "his",
       "her",
       "their"
      ],
      "resposta": [
       [
        "their"
       ]
      ],
      "feedback": {
       "his": "Tom and Rosa = they → THEIR.",
       "her": "Tom and Rosa = they → THEIR."
      }
     }
    ],
    "solucao": "Ben loves **his** sister. Lucy loves **her** dog. Tom and Rosa love **their** children.",
    "etiquetas": [
     {
      "codigo": "BASE-F",
      "foco": "possessivos (his/her/their)"
     }
    ]
   },
   {
    "titulo": "True or false?",
    "tipo": "Escape lock",
    "onomatopeia": "BOOM!",
    "passos": [
     [
      "👀",
      "Read the sentences.",
      "Leia as frases sobre a família do Ben."
     ],
     [
      "👆",
      "Click TRUE or FALSE.",
      "Clique em TRUE (verdadeiro) ou FALSE (falso)."
     ]
    ],
    "dicas": [
     "Check all the clues: A, B and C.",
     "Max is a ==dog==. Lucy is Ben's ==sister==."
    ],
    "partes": [
     {
      "tipo": "classificar",
      "categorias": [
       "TRUE",
       "FALSE"
      ],
      "itens": [
       {
        "texto": "Rosa is Ben's mother.",
        "resposta": 0
       },
       {
        "texto": "Lucy is Ben's brother.",
        "resposta": 1
       },
       {
        "texto": "Tom and Rosa are Lucy's parents.",
        "resposta": 0
       },
       {
        "texto": "Max is a cat.",
        "resposta": 1
       }
      ]
     }
    ],
    "solucao": "Lucy is Ben's **sister**, and Max is a **dog**. The other sentences are true.",
    "etiquetas": [
     {
      "codigo": "BASE-F",
      "foco": "verbo to be + família"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Ben's family",
   "personagem": "max",
   "inicio": "Ben's family ",
   "tarefa": "escrever uma frase sobre a família do Ben usando his/her/their.",
   "foco": "possessivos + to be",
   "passos": [
    [
     "✍️",
     "Write about Ben's family.",
     "Escreva uma frase sobre a família do Ben. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Use his, her or their.",
     "Ex.: Lucy loves her dog."
    ]
   ]
  }
 },
 {
  "id": "b2-vizinhos-d1",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "vizinhos",
  "ordem": 2,
  "tema": "Family & people",
  "degrau": 1,
  "mes": "2026-10",
  "numero": "#02",
  "titulo": "Meet the Neighbours",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! Ben has new [[neighbours|vizinhos]]. Let's meet them!"
  },
  "evidencias": [],
  "travas": [
   {
    "titulo": "Picture words",
    "tipo": "Pictures",
    "onomatopeia": "YES!",
    "passos": [
     [
      "👆",
      "Click the right word.",
      "Para cada figura, clique na palavra certa."
     ]
    ],
    "dicas": [
     "==old== = velho · ==young== = jovem",
     "==happy== = feliz · ==sad== = triste"
    ],
    "partes": [
     {
      "tipo": "escolha",
      "figura": "🧓",
      "estilo": "pilulas",
      "opcoes": [
       "old",
       "young"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "figura": "👶",
      "estilo": "pilulas",
      "opcoes": [
       "old",
       "young"
      ],
      "resposta": 1
     },
     {
      "tipo": "escolha",
      "figura": "😀",
      "estilo": "pilulas",
      "opcoes": [
       "happy",
       "sad"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "figura": "😢",
      "estilo": "pilulas",
      "opcoes": [
       "happy",
       "sad"
      ],
      "resposta": 1
     }
    ],
    "solucao": "🧓 old · 👶 young · 😀 happy · 😢 sad",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "vocabulário: descrever pessoas"
     }
    ]
   },
   {
    "titulo": "Listen and click",
    "tipo": "Listening",
    "onomatopeia": "BOOM!",
    "passos": [
     [
      "🎧",
      "Listen.",
      "Ouça o áudio. Pode repetir quantas vezes quiser."
     ],
     [
      "👆",
      "Click the answer.",
      "Clique na resposta que combina com o que você ouviu."
     ]
    ],
    "dicas": [
     "==happy== = 😀 · ==old== = 🧓",
     "Toque em 📄 TEXT para ler o áudio."
    ],
    "partes": [
     {
      "tipo": "audio",
      "fala": "She is happy.",
      "velocidade": 0.8
     },
     {
      "tipo": "escolha",
      "estilo": "figuras",
      "opcoes": [
       {
        "emoji": "😢"
       },
       {
        "emoji": "😀"
       }
      ],
      "resposta": 1
     },
     {
      "tipo": "audio",
      "fala": "He is old.",
      "velocidade": 0.8
     },
     {
      "tipo": "escolha",
      "estilo": "figuras",
      "opcoes": [
       {
        "emoji": "🧓"
       },
       {
        "emoji": "👶"
       }
      ],
      "resposta": 0
     }
    ],
    "solucao": "\"She is happy.\" 😀 · \"He is old.\" 🧓",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "compreensão oral: descrever pessoas"
     }
    ]
   },
   {
    "titulo": "Is or isn't?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete with IS or ISN'T.",
      "Complete com IS (é/está) ou ISN'T (não é/não está)."
     ]
    ],
    "dicas": [
     "==isn't== = is not = não é",
     "Ben is happy → he ==isn't== sad."
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "Ben ___ sad. He is happy.",
      "blocos": [
       "isn't",
       "is"
      ],
      "resposta": [
       [
        "isn't"
       ]
      ],
      "figura": "😀",
      "feedback": {
       "is": "Ben is happy, so he ISN'T sad."
      }
     },
     {
      "tipo": "montar",
      "frase": "Grandpa ___ old.",
      "blocos": [
       "isn't",
       "is"
      ],
      "resposta": [
       [
        "is"
       ]
      ],
      "figura": "🧓",
      "feedback": {
       "isn't": "Look at the picture: Grandpa IS old."
      }
     }
    ],
    "solucao": "Ben **isn't** sad. He is happy. Grandpa **is** old.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "verbo to be (is/isn't)"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "My friend is ",
   "tarefa": "descrever um amigo (My friend is…).",
   "foco": "Family & people",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: My friend is…",
     "Exemplo: My friend is happy."
    ]
   ]
  }
 },
 {
  "id": "b2-vizinhos-d2",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "vizinhos",
  "ordem": 2,
  "tema": "Family & people",
  "degrau": 2,
  "mes": "2026-10",
  "numero": "#02",
  "titulo": "Meet the Neighbours",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! Ben has new [[neighbours|vizinhos]]. Read the clues and meet them!"
  },
  "evidencias": [
   {
    "id": "A",
    "aba": "A · Neighbours",
    "blocos": [
     {
      "tipo": "fichas",
      "fichas": [
       {
        "personagem": "sam",
        "nome": "SAM",
        "linhas": [
         "13 years old",
         "[[tall|alto]]"
        ]
       },
       {
        "personagem": "mia",
        "nome": "MIA",
        "linhas": [
         "11 years old",
         "[[short|baixa]]",
         "[[long hair|cabelo comprido]]"
        ]
       },
       {
        "personagem": "paulo",
        "nome": "MR. PAULO",
        "linhas": [
         "70 years old"
        ]
       }
      ]
     }
    ]
   },
   {
    "id": "B",
    "aba": "B · Message",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "perfil",
      "personagem": "ben",
      "nome": "Ben",
      "meta": "message"
     },
     {
      "tipo": "post",
      "texto": "My new [[neighbours|vizinhos]] are great! Sam is tall. He isn't short. Mia has long hair. Mr. Paulo is old, but he is very happy."
     }
    ]
   },
   {
    "id": "C",
    "aba": "C · Audio",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "audio",
      "personagem": "mia",
      "nome": "Mia",
      "meta": "voice message",
      "velocidade": 0.85,
      "fala": "Hi! I'm Mia. I'm eleven. I have a cat. Its name is Luna."
     }
    ]
   }
  ],
  "travas": [
   {
    "titulo": "Read and listen",
    "tipo": "Evidence",
    "onomatopeia": "YES!",
    "passos": [
     [
      "👀",
      "Read message B.",
      "Leia a mensagem (pista B)."
     ],
     [
      "🎧",
      "Listen to audio C.",
      "Ouça o áudio (pista C)."
     ],
     [
      "👆",
      "Choose the answers.",
      "Escolha as respostas."
     ]
    ],
    "dicas": [
     "Ben says: \"Sam is ==tall==.\"",
     "Mia says: \"Its name is ==Luna==.\""
    ],
    "partes": [
     {
      "tipo": "escolha",
      "pergunta": "Who is tall?",
      "opcoes": [
       "Mr. Paulo",
       "Mia",
       "Sam"
      ],
      "resposta": 2
     },
     {
      "tipo": "escolha",
      "pergunta": "What is Mia's cat's name?",
      "opcoes": [
       "Luna",
       "Rex",
       "Max"
      ],
      "resposta": 0
     }
    ],
    "solucao": "Who is tall? **Sam** · What is Mia's cat's name? **Luna**",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "localizar informação"
     }
    ]
   },
   {
    "titulo": "Is, isn't or aren't?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentences.",
      "Complete com is, isn't ou aren't."
     ]
    ],
    "dicas": [
     "he/she → ==isn't== · they → ==aren't==",
     "Mia and Sam are young → they ==aren't== old."
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "Sam ___ tall.",
      "blocos": [
       "are",
       "isn't",
       "is"
      ],
      "resposta": [
       [
        "is"
       ]
      ]
     },
     {
      "tipo": "montar",
      "frase": "Sam ___ short.",
      "blocos": [
       "is",
       "isn't",
       "aren't"
      ],
      "resposta": [
       [
        "isn't"
       ]
      ],
      "feedback": {
       "is": "Sam is tall, so he ISN'T short."
      }
     },
     {
      "tipo": "montar",
      "frase": "Mia and Sam ___ old.",
      "blocos": [
       "aren't",
       "is",
       "isn't"
      ],
      "resposta": [
       [
        "aren't"
       ]
      ],
      "feedback": {
       "isn't": "Mia and Sam = they → AREN'T."
      }
     }
    ],
    "solucao": "Sam **is** tall. Sam **isn't** short. Mia and Sam **aren't** old.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "verbo to be (negativo)"
     }
    ]
   },
   {
    "titulo": "Has or have?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Choose HAS or HAVE.",
      "Escolha HAS (he/she) ou HAVE (I/you/we/they)."
     ]
    ],
    "dicas": [
     "I/you/we/they → ==have== · he/she → ==has==",
     "Mia = she → ==has=="
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "Mia ___ long hair.",
      "blocos": [
       "is",
       "have",
       "has"
      ],
      "resposta": [
       [
        "has"
       ]
      ],
      "figura": "👧",
      "feedback": {
       "have": "Mia = she → HAS."
      }
     },
     {
      "tipo": "montar",
      "frase": "I ___ a dog.",
      "blocos": [
       "has",
       "have",
       "am"
      ],
      "resposta": [
       [
        "have"
       ]
      ],
      "figura": "🐶",
      "feedback": {
       "has": "With I → HAVE."
      }
     }
    ],
    "solucao": "Mia **has** long hair. I **have** a dog.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "have/has"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "My neighbour ",
   "tarefa": "descrever um vizinho ou amigo.",
   "foco": "Family & people",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: My neighbour…",
     "Exemplo: My neighbour is old. He has a dog."
    ]
   ]
  }
 },
 {
  "id": "b2-vizinhos-d3",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "vizinhos",
  "ordem": 2,
  "tema": "Family & people",
  "degrau": 3,
  "mes": "2026-10",
  "numero": "#02",
  "titulo": "Meet the Neighbours",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! Someone left a [[note|bilhete]] for Ben. Who wrote it?"
  },
  "evidencias": [
   {
    "id": "A",
    "aba": "A · Note",
    "moldura": "caderno",
    "blocos": [
     {
      "tipo": "meta",
      "texto": "A note on Ben's door"
     },
     {
      "tipo": "texto",
      "texto": "Hi! I'm your new neighbour. I'm short and I have long hair. I have a cat."
     }
    ]
   },
   {
    "id": "B",
    "aba": "B · People",
    "blocos": [
     {
      "tipo": "fichas",
      "fichas": [
       {
        "personagem": "lucy",
        "nome": "LUCY",
        "linhas": [
         "short",
         "long hair",
         "has a dog"
        ]
       },
       {
        "personagem": "mia",
        "nome": "MIA",
        "linhas": [
         "short",
         "long hair",
         "has a cat"
        ]
       },
       {
        "personagem": "sam",
        "nome": "SAM",
        "linhas": [
         "tall",
         "short hair",
         "has a cat"
        ]
       }
      ]
     }
    ]
   },
   {
    "id": "C",
    "aba": "C · Audio",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "audio",
      "personagem": "paulo",
      "nome": "Mr. Paulo",
      "meta": "voice message",
      "velocidade": 0.85,
      "fala": "Hello! I'm Mr. Paulo. I saw the girl with the note. She has a cat, and she isn't tall."
     }
    ]
   }
  ],
  "travas": [
   {
    "titulo": "Who wrote the note?",
    "tipo": "Evidence",
    "onomatopeia": "GOTCHA!",
    "passos": [
     [
      "🔎",
      "Compare the clues.",
      "Compare as pistas A e B."
     ],
     [
      "👆",
      "Click the person.",
      "Clique em quem escreveu o bilhete."
     ]
    ],
    "dicas": [
     "The note says: ==short==, ==long hair==, ==a cat==.",
     "Lucy has a dog. Sam is tall."
    ],
    "partes": [
     {
      "tipo": "escolha",
      "estilo": "pessoas",
      "pergunta": "",
      "opcoes": [
       {
        "personagem": "sam",
        "texto": "SAM"
       },
       {
        "personagem": "lucy",
        "texto": "LUCY"
       },
       {
        "personagem": "mia",
        "texto": "MIA"
       }
      ],
      "resposta": 2,
      "feedback": {
       "0": "Sam is tall and has short hair.",
       "1": "Lucy has a dog, not a cat."
      }
     }
    ],
    "solucao": "It's **Mia**: short, long hair and a cat!",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "cruzar informações"
     }
    ]
   },
   {
    "titulo": "Mr. Paulo's message",
    "tipo": "Listening",
    "onomatopeia": "YES!",
    "passos": [
     [
      "🎧",
      "Listen to audio C.",
      "Ouça o áudio (pista C). Pode repetir ou abrir o texto."
     ],
     [
      "👆",
      "Answer the questions.",
      "Responda às perguntas."
     ]
    ],
    "dicas": [
     "Listen for ==cat== and ==tall==.",
     "Paulo says: \"She has a cat, and she ==isn't== tall.\""
    ],
    "partes": [
     {
      "tipo": "audio",
      "evidencia": "C"
     },
     {
      "tipo": "escolha",
      "pergunta": "What does the girl have?",
      "opcoes": [
       "a bike",
       "a cat",
       "a dog"
      ],
      "resposta": 1
     },
     {
      "tipo": "escolha",
      "pergunta": "Is the girl tall?",
      "opcoes": [
       "Yes, she is.",
       "No, he isn't.",
       "No, she isn't."
      ],
      "resposta": 2
     }
    ],
    "solucao": "What does the girl have? **a cat** · Is the girl tall? **No, she isn't.**",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "compreensão oral: descrever pessoas"
     }
    ]
   },
   {
    "titulo": "Is, isn't or have?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentences.",
      "Complete as frases com a palavra certa."
     ]
    ],
    "dicas": [
     "he/she → ==is / isn't / has== · they → ==are / aren't / have==",
     "Lucy and Mia = they → ==have=="
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "Mia ___ short.",
      "blocos": [
       "isn't",
       "are",
       "is"
      ],
      "resposta": [
       [
        "is"
       ]
      ]
     },
     {
      "tipo": "montar",
      "frase": "Sam ___ short. He is tall.",
      "blocos": [
       "isn't",
       "aren't",
       "is"
      ],
      "resposta": [
       [
        "isn't"
       ]
      ],
      "feedback": {
       "is": "Sam is tall → he ISN'T short."
      }
     },
     {
      "tipo": "montar",
      "frase": "Lucy and Mia ___ long hair.",
      "blocos": [
       "have",
       "is",
       "has"
      ],
      "resposta": [
       [
        "have"
       ]
      ],
      "feedback": {
       "has": "Lucy and Mia = they → HAVE."
      }
     }
    ],
    "solucao": "Mia **is** short. Sam **isn't** short. He is tall. Lucy and Mia **have** long hair.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "to be + have/has"
     }
    ]
   },
   {
    "titulo": "True or false?",
    "tipo": "Escape lock",
    "onomatopeia": "BOOM!",
    "passos": [
     [
      "👀",
      "Read the sentences.",
      "Leia as frases."
     ],
     [
      "👆",
      "Click TRUE or FALSE.",
      "Clique em TRUE (verdadeiro) ou FALSE (falso). Confira nas pistas."
     ]
    ],
    "dicas": [
     "Check clue B.",
     "Sam is ==tall==. Mia and Lucy are ==short==."
    ],
    "partes": [
     {
      "tipo": "classificar",
      "categorias": [
       "TRUE",
       "FALSE"
      ],
      "itens": [
       {
        "texto": "Mia has a cat.",
        "resposta": 0
       },
       {
        "texto": "Sam is short.",
        "resposta": 1
       },
       {
        "texto": "Lucy has a dog.",
        "resposta": 0
       },
       {
        "texto": "Mia and Lucy are tall.",
        "resposta": 1
       }
      ]
     }
    ],
    "solucao": "FALSE: \"Sam is short.\" · \"Mia and Lucy are tall.\"",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "to be + have/has"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "My neighbour ",
   "tarefa": "descrever um vizinho ou amigo usando is/isn't e has.",
   "foco": "Family & people",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: My neighbour…",
     "Exemplo: My neighbour is tall. She has a cat."
    ]
   ]
  }
 },
 {
  "id": "b3-dia-do-ben-d1",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "dia-do-ben",
  "ordem": 3,
  "tema": "Routine & time",
  "degrau": 1,
  "mes": "2026-10",
  "numero": "#03",
  "titulo": "Ben's Day",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! Let's see Ben's [[day|dia]]!"
  },
  "evidencias": [],
  "travas": [
   {
    "titulo": "Picture words",
    "tipo": "Pictures",
    "onomatopeia": "YES!",
    "passos": [
     [
      "👆",
      "Click the right word.",
      "Para cada figura, clique na palavra certa."
     ]
    ],
    "dicas": [
     "==wake up== = acordar · ==sleep== = dormir",
     "==eat breakfast== = tomar café · ==go to school== = ir à escola"
    ],
    "partes": [
     {
      "tipo": "escolha",
      "figura": "⏰",
      "estilo": "pilulas",
      "opcoes": [
       "wake up",
       "sleep"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "figura": "🍳",
      "estilo": "pilulas",
      "opcoes": [
       "eat breakfast",
       "go to school"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "figura": "🏫",
      "estilo": "pilulas",
      "opcoes": [
       "go to school",
       "sleep"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "figura": "😴",
      "estilo": "pilulas",
      "opcoes": [
       "wake up",
       "sleep"
      ],
      "resposta": 1
     }
    ],
    "solucao": "⏰ wake up · 🍳 eat breakfast · 🏫 go to school · 😴 sleep",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "vocabulário: rotina"
     }
    ]
   },
   {
    "titulo": "Listen and click",
    "tipo": "Listening",
    "onomatopeia": "BOOM!",
    "passos": [
     [
      "🎧",
      "Listen.",
      "Ouça o áudio. Pode repetir quantas vezes quiser."
     ],
     [
      "👆",
      "Click the answer.",
      "Clique na resposta que combina com o que você ouviu."
     ]
    ],
    "dicas": [
     "==seven== = 7 · ==nine== = 9",
     "O ponteiro pequeno mostra a hora: 🕖 = 7:00, 🕘 = 9:00."
    ],
    "partes": [
     {
      "tipo": "audio",
      "fala": "I wake up at seven o'clock.",
      "velocidade": 0.8
     },
     {
      "tipo": "escolha",
      "estilo": "figuras",
      "opcoes": [
       {
        "emoji": "🕖"
       },
       {
        "emoji": "🕒"
       }
      ],
      "resposta": 0
     },
     {
      "tipo": "audio",
      "fala": "I go to bed at nine o'clock.",
      "velocidade": 0.8
     },
     {
      "tipo": "escolha",
      "estilo": "figuras",
      "opcoes": [
       {
        "emoji": "🕓"
       },
       {
        "emoji": "🕘"
       }
      ],
      "resposta": 1
     }
    ],
    "solucao": "\"I wake up at seven o'clock.\" 🕖 · \"I go to bed at nine o'clock.\" 🕘",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "compreensão oral: horas"
     }
    ]
   },
   {
    "titulo": "Complete the sentence",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentence.",
      "Toque no verbo certo para completar a frase."
     ]
    ],
    "dicas": [
     "==wake up== = acordar · ==go== = ir",
     "I wake up. I go to school."
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "I ___ up at 7.",
      "blocos": [
       "sleep",
       "wake"
      ],
      "resposta": [
       [
        "wake"
       ]
      ],
      "figura": "⏰",
      "feedback": {
       "sleep": "Look at the alarm clock ⏰: I WAKE up."
      }
     },
     {
      "tipo": "montar",
      "frase": "I ___ to school.",
      "blocos": [
       "go",
       "eat"
      ],
      "resposta": [
       [
        "go"
       ]
      ],
      "figura": "🏫",
      "feedback": {
       "eat": "We EAT food. To school we GO."
      }
     }
    ],
    "solucao": "I **wake** up at 7. I **go** to school.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "rotina (I + verbo)"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "I wake up at ",
   "tarefa": "dizer a que horas acorda.",
   "foco": "Routine & time",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: I wake up at…",
     "Exemplo: I wake up at six o'clock."
    ]
   ]
  }
 },
 {
  "id": "b3-dia-do-ben-d2",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "dia-do-ben",
  "ordem": 3,
  "tema": "Routine & time",
  "degrau": 2,
  "mes": "2026-10",
  "numero": "#03",
  "titulo": "Ben's Day",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! Let's see Ben's [[day|dia]]. Read the clues!"
  },
  "evidencias": [
   {
    "id": "A",
    "aba": "A · Ben's day",
    "blocos": [
     {
      "tipo": "linha",
      "itens": [
       [
        "7:00",
        "wake up"
       ],
       [
        "7:30",
        "[[eat breakfast|tomar café da manhã]]"
       ],
       [
        "8:00",
        "go to school"
       ],
       [
        "9:30 p.m.",
        "[[go to bed|ir para a cama]]"
       ]
      ]
     }
    ]
   },
   {
    "id": "B",
    "aba": "B · Message",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "perfil",
      "personagem": "ben",
      "nome": "Ben",
      "meta": "message"
     },
     {
      "tipo": "post",
      "texto": "I [[wake up|acordo]] at seven o'clock. I eat breakfast with my sister. We go to school [[by bus|de ônibus]]."
     }
    ]
   },
   {
    "id": "C",
    "aba": "C · Audio",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "audio",
      "personagem": "lucy",
      "nome": "Lucy",
      "meta": "voice message",
      "velocidade": 0.85,
      "fala": "I wake up at seven thirty. I go to school at eight o'clock with Ben."
     }
    ]
   }
  ],
  "travas": [
   {
    "titulo": "Read and listen",
    "tipo": "Evidence",
    "onomatopeia": "YES!",
    "passos": [
     [
      "👀",
      "Read message B.",
      "Leia a mensagem (pista B)."
     ],
     [
      "🎧",
      "Listen to audio C.",
      "Ouça o áudio (pista C)."
     ],
     [
      "👆",
      "Choose the answers.",
      "Escolha as respostas."
     ]
    ],
    "dicas": [
     "Ben says: \"I wake up at ==seven o'clock==.\"",
     "Lucy says: \"I wake up at ==seven thirty==.\" = 7:30"
    ],
    "partes": [
     {
      "tipo": "escolha",
      "pergunta": "Ben wakes up at…",
      "opcoes": [
       "7:30",
       "7:00",
       "8:00"
      ],
      "resposta": 1
     },
     {
      "tipo": "escolha",
      "pergunta": "Lucy wakes up at…",
      "opcoes": [
       "7:30",
       "9:30",
       "7:00"
      ],
      "resposta": 0,
      "feedback": {
       "2": "Ben wakes up at 7:00. Listen to Lucy!"
      }
     }
    ],
    "solucao": "Ben wakes up at… **7:00** · Lucy wakes up at… **7:30**",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "localizar informação: horas"
     }
    ]
   },
   {
    "titulo": "Routine verbs",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentences.",
      "Complete com o verbo certo."
     ]
    ],
    "dicas": [
     "I / we / you / they → verbo sem -s",
     "I ==wake== · we ==go== · I ==eat=="
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "I ___ up at seven.",
      "blocos": [
       "wakes",
       "waking",
       "wake"
      ],
      "resposta": [
       [
        "wake"
       ]
      ],
      "figura": "⏰",
      "feedback": {
       "wakes": "With I → WAKE (no -s)."
      }
     },
     {
      "tipo": "montar",
      "frase": "We ___ to school by bus.",
      "blocos": [
       "goes",
       "go",
       "going"
      ],
      "resposta": [
       [
        "go"
       ]
      ],
      "figura": "🚌",
      "feedback": {
       "goes": "With WE → GO (no -s)."
      }
     },
     {
      "tipo": "montar",
      "frase": "I ___ breakfast at 7:30.",
      "blocos": [
       "eats",
       "eating",
       "eat"
      ],
      "resposta": [
       [
        "eat"
       ]
      ],
      "figura": "🍳",
      "feedback": {
       "eats": "With I → EAT (no -s)."
      }
     }
    ],
    "solucao": "I **wake** up at seven. We **go** to school by bus. I **eat** breakfast at 7:30.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "simple present (I/we)"
     }
    ]
   },
   {
    "titulo": "Put the day in order",
    "tipo": "Order",
    "onomatopeia": "POW!",
    "passos": [
     [
      "✋",
      "Put the day in order.",
      "Coloque o dia do Ben em ordem: arraste ou use as setas."
     ]
    ],
    "dicas": [
     "Look at clue A: ==7:00==, ==7:30==, ==8:00==, ==9:30 p.m.==",
     "First wake up, then breakfast, then school, then bed."
    ],
    "partes": [
     {
      "tipo": "ordenar",
      "itens": [
       "I wake up.",
       "I eat breakfast.",
       "I go to school.",
       "I go to bed."
      ],
      "embaralhar": [
       2,
       0,
       3,
       1
      ]
     }
    ],
    "solucao": "wake up → eat breakfast → go to school → go to bed",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "sequência da rotina"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "I wake up at ",
   "tarefa": "dizer a que horas acorda e vai para a escola.",
   "foco": "Routine & time",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: I wake up at…",
     "Exemplo: I wake up at six o'clock. I go to school at seven."
    ]
   ]
  }
 },
 {
  "id": "b3-dia-do-ben-d3",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "dia-do-ben",
  "ordem": 3,
  "tema": "Routine & time",
  "degrau": 3,
  "mes": "2026-10",
  "numero": "#03",
  "titulo": "Ben's Day",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! We found a [[note|bilhete]] in the classroom. Who wrote it?"
  },
  "evidencias": [
   {
    "id": "A",
    "aba": "A · Note",
    "moldura": "caderno",
    "blocos": [
     {
      "tipo": "meta",
      "texto": "A note in the classroom"
     },
     {
      "tipo": "texto",
      "texto": "I wake up at six thirty. I go to school [[by bike|de bicicleta]]. I go to bed at nine."
     }
    ]
   },
   {
    "id": "B",
    "aba": "B · People",
    "blocos": [
     {
      "tipo": "fichas",
      "fichas": [
       {
        "personagem": "ben",
        "nome": "BEN",
        "linhas": [
         "wake up: 7:00",
         "school: by bus",
         "bed: 9:30"
        ]
       },
       {
        "personagem": "sam",
        "nome": "SAM",
        "linhas": [
         "wake up: 6:00",
         "school: [[on foot|a pé]]",
         "bed: 10:00"
        ]
       },
       {
        "personagem": "mia",
        "nome": "MIA",
        "linhas": [
         "wake up: 6:30",
         "school: by bike",
         "bed: 9:00"
        ]
       }
      ]
     }
    ]
   },
   {
    "id": "C",
    "aba": "C · Audio",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "audio",
      "personagem": "sam",
      "nome": "Sam",
      "meta": "voice message",
      "velocidade": 0.85,
      "fala": "Hi! I'm Sam. I wake up at six o'clock. I walk to school with my brothers. I go to bed at ten."
     }
    ]
   }
  ],
  "travas": [
   {
    "titulo": "Who wrote the note?",
    "tipo": "Evidence",
    "onomatopeia": "GOTCHA!",
    "passos": [
     [
      "🔎",
      "Compare the clues.",
      "Compare as pistas A e B."
     ],
     [
      "👆",
      "Click the person.",
      "Clique em quem escreveu o bilhete."
     ]
    ],
    "dicas": [
     "The note says: ==6:30==, ==by bike==, ==bed at 9==.",
     "Compare the times in clue B."
    ],
    "partes": [
     {
      "tipo": "escolha",
      "estilo": "pessoas",
      "pergunta": "",
      "opcoes": [
       {
        "personagem": "mia",
        "texto": "MIA"
       },
       {
        "personagem": "ben",
        "texto": "BEN"
       },
       {
        "personagem": "sam",
        "texto": "SAM"
       }
      ],
      "resposta": 0,
      "feedback": {
       "1": "Ben wakes up at 7:00 and goes by bus.",
       "2": "Sam wakes up at 6:00 and goes on foot."
      }
     }
    ],
    "solucao": "It's **Mia**: 6:30, by bike, bed at 9!",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "cruzar informações"
     }
    ]
   },
   {
    "titulo": "Sam's message",
    "tipo": "Listening",
    "onomatopeia": "YES!",
    "passos": [
     [
      "🎧",
      "Listen to audio C.",
      "Ouça o áudio (pista C). Pode repetir ou abrir o texto."
     ],
     [
      "👆",
      "Answer the questions.",
      "Responda às perguntas."
     ]
    ],
    "dicas": [
     "Listen for ==six== and ==walk==.",
     "\"I ==walk== to school\" = on foot (a pé)."
    ],
    "partes": [
     {
      "tipo": "audio",
      "evidencia": "C"
     },
     {
      "tipo": "escolha",
      "pergunta": "Sam wakes up at…",
      "opcoes": [
       "seven o'clock",
       "six o'clock",
       "six thirty"
      ],
      "resposta": 1
     },
     {
      "tipo": "escolha",
      "pergunta": "Sam goes to school…",
      "opcoes": [
       "by bike",
       "by bus",
       "on foot"
      ],
      "resposta": 2
     }
    ],
    "solucao": "Sam wakes up at… **six o'clock** · Sam goes to school… **on foot**",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "compreensão oral: rotina"
     }
    ]
   },
   {
    "titulo": "Routine verbs",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentences.",
      "Complete com o verbo certo."
     ]
    ],
    "dicas": [
     "I / we / they → verbo sem -s",
     "We ==have== breakfast. They ==go== to bed."
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "I ___ to school by bike.",
      "blocos": [
       "going",
       "go",
       "goes"
      ],
      "resposta": [
       [
        "go"
       ]
      ]
     },
     {
      "tipo": "montar",
      "frase": "We ___ breakfast at seven.",
      "blocos": [
       "having",
       "have",
       "has"
      ],
      "resposta": [
       [
        "have"
       ]
      ],
      "feedback": {
       "has": "With WE → HAVE."
      }
     },
     {
      "tipo": "montar",
      "frase": "They ___ to bed at nine.",
      "blocos": [
       "go",
       "goes",
       "are"
      ],
      "resposta": [
       [
        "go"
       ]
      ],
      "feedback": {
       "goes": "With THEY → GO (no -s)."
      }
     }
    ],
    "solucao": "I **go** to school by bike. We **have** breakfast at seven. They **go** to bed at nine.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "simple present (I/we/they)"
     }
    ]
   },
   {
    "titulo": "True or false?",
    "tipo": "Escape lock",
    "onomatopeia": "BOOM!",
    "passos": [
     [
      "👀",
      "Read the sentences.",
      "Leia as frases."
     ],
     [
      "👆",
      "Click TRUE or FALSE.",
      "Clique em TRUE (verdadeiro) ou FALSE (falso). Confira nas pistas."
     ]
    ],
    "dicas": [
     "Check clues B and C.",
     "Sam wakes up at ==six== and goes ==on foot==."
    ],
    "partes": [
     {
      "tipo": "classificar",
      "categorias": [
       "TRUE",
       "FALSE"
      ],
      "itens": [
       {
        "texto": "Ben goes to school by bus.",
        "resposta": 0
       },
       {
        "texto": "Sam wakes up at seven.",
        "resposta": 1
       },
       {
        "texto": "Mia goes to bed at nine.",
        "resposta": 0
       },
       {
        "texto": "Sam goes to school by bike.",
        "resposta": 1
       }
      ]
     }
    ],
    "solucao": "FALSE: \"Sam wakes up at seven.\" · \"Sam goes to school by bike.\"",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "rotina"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "I wake up at ",
   "tarefa": "contar a sua rotina com horários.",
   "foco": "Routine & time",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: I wake up at…",
     "Exemplo: I wake up at six thirty. I go to school by bus."
    ]
   ]
  }
 },
 {
  "id": "b4-semana-d1",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "semana",
  "ordem": 4,
  "tema": "Routine & time",
  "degrau": 1,
  "mes": "2026-10",
  "numero": "#04",
  "titulo": "The Busy Week",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! Lucy has a [[busy week|semana cheia]]. Let's see!"
  },
  "evidencias": [],
  "travas": [
   {
    "titulo": "Picture words",
    "tipo": "Pictures",
    "onomatopeia": "YES!",
    "passos": [
     [
      "👆",
      "Click the right word.",
      "Para cada figura, clique na palavra certa."
     ]
    ],
    "dicas": [
     "MON = ==Monday== = segunda · FRI = ==Friday== = sexta",
     "SAT = ==Saturday== = sábado · WED = ==Wednesday== = quarta"
    ],
    "partes": [
     {
      "tipo": "escolha",
      "figura": "MON",
      "estilo": "pilulas",
      "opcoes": [
       "Monday",
       "Friday"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "figura": "FRI",
      "estilo": "pilulas",
      "opcoes": [
       "Tuesday",
       "Friday"
      ],
      "resposta": 1
     },
     {
      "tipo": "escolha",
      "figura": "SAT",
      "estilo": "pilulas",
      "opcoes": [
       "Sunday",
       "Saturday"
      ],
      "resposta": 1
     },
     {
      "tipo": "escolha",
      "figura": "WED",
      "estilo": "pilulas",
      "opcoes": [
       "Wednesday",
       "Thursday"
      ],
      "resposta": 0
     }
    ],
    "solucao": "MON Monday · FRI Friday · SAT Saturday · WED Wednesday",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "vocabulário: dias da semana"
     }
    ]
   },
   {
    "titulo": "Listen and click",
    "tipo": "Listening",
    "onomatopeia": "BOOM!",
    "passos": [
     [
      "🎧",
      "Listen.",
      "Ouça o áudio. Pode repetir quantas vezes quiser."
     ],
     [
      "👆",
      "Click the answer.",
      "Clique na resposta que combina com o que você ouviu."
     ]
    ],
    "dicas": [
     "==Monday== = MON · ==Friday== = FRI",
     "Toque em 📄 TEXT para ler o áudio."
    ],
    "partes": [
     {
      "tipo": "audio",
      "fala": "Lucy plays soccer on Monday.",
      "velocidade": 0.8
     },
     {
      "tipo": "escolha",
      "estilo": "pilulas",
      "opcoes": [
       "MON",
       "FRI"
      ],
      "resposta": 0
     },
     {
      "tipo": "audio",
      "fala": "Ben swims on Friday.",
      "velocidade": 0.8
     },
     {
      "tipo": "escolha",
      "estilo": "pilulas",
      "opcoes": [
       "WED",
       "FRI"
      ],
      "resposta": 1
     }
    ],
    "solucao": "\"Lucy plays soccer on Monday.\" MON · \"Ben swims on Friday.\" FRI",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "compreensão oral: dias da semana"
     }
    ]
   },
   {
    "titulo": "Add -s",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete with the verb.",
      "Com he/she (ele/ela), o verbo ganha -S: she plays."
     ]
    ],
    "dicas": [
     "he/she → verbo + ==s==",
     "Lucy ==plays== · Ben ==swims=="
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "Lucy ___ soccer.",
      "blocos": [
       "plays",
       "play"
      ],
      "resposta": [
       [
        "plays"
       ]
      ],
      "figura": "👧⚽",
      "feedback": {
       "play": "Lucy = she → PLAYS (with -s)."
      }
     },
     {
      "tipo": "montar",
      "frase": "Ben ___ on Fridays.",
      "blocos": [
       "swims",
       "swim"
      ],
      "resposta": [
       [
        "swims"
       ]
      ],
      "figura": "👦🏊",
      "feedback": {
       "swim": "Ben = he → SWIMS (with -s)."
      }
     }
    ],
    "solucao": "Lucy **plays** soccer. Ben **swims** on Fridays.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "simple present (he/she + -s)"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "On Monday, I ",
   "tarefa": "dizer o que faz num dia da semana.",
   "foco": "Routine & time",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: On Monday, I…",
     "Exemplo: On Monday, I play soccer."
    ]
   ]
  }
 },
 {
  "id": "b4-semana-d2",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "semana",
  "ordem": 4,
  "tema": "Routine & time",
  "degrau": 2,
  "mes": "2026-10",
  "numero": "#04",
  "titulo": "The Busy Week",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! Lucy has a [[busy week|semana cheia]]. Read the clues!"
  },
  "evidencias": [
   {
    "id": "A",
    "aba": "A · Lucy's week",
    "blocos": [
     {
      "tipo": "semana",
      "titulo": "LUCY'S WEEK",
      "dias": [
       [
        "MON",
        "⚽"
       ],
       [
        "TUE",
        "🎹"
       ],
       [
        "WED",
        "⚽"
       ],
       [
        "THU",
        ""
       ],
       [
        "FRI",
        "🏊"
       ]
      ]
     }
    ]
   },
   {
    "id": "B",
    "aba": "B · Message",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "perfil",
      "personagem": "lucy",
      "nome": "Lucy",
      "meta": "message"
     },
     {
      "tipo": "post",
      "texto": "I play soccer on Mondays and Wednesdays. I play the [[piano|piano]] on Tuesdays. I [[never|nunca]] play on Thursdays!"
     }
    ]
   },
   {
    "id": "C",
    "aba": "C · Audio",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "audio",
      "personagem": "ben",
      "nome": "Ben",
      "meta": "voice message",
      "velocidade": 0.85,
      "fala": "My sister Lucy always plays soccer on Mondays. On Fridays, she swims with me."
     }
    ]
   }
  ],
  "travas": [
   {
    "titulo": "Read and listen",
    "tipo": "Evidence",
    "onomatopeia": "YES!",
    "passos": [
     [
      "👀",
      "Read message B.",
      "Leia a mensagem (pista B)."
     ],
     [
      "🎧",
      "Listen to audio C.",
      "Ouça o áudio (pista C)."
     ],
     [
      "👆",
      "Choose the answers.",
      "Escolha as respostas."
     ]
    ],
    "dicas": [
     "Lucy says: \"I play the piano on ==Tuesdays==.\"",
     "Ben says: \"On Fridays, she ==swims==.\""
    ],
    "partes": [
     {
      "tipo": "escolha",
      "pergunta": "Lucy plays the piano on…",
      "opcoes": [
       "Tuesdays",
       "Mondays",
       "Fridays"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "pergunta": "On Fridays, Lucy…",
      "opcoes": [
       "swims",
       "plays the piano",
       "plays soccer"
      ],
      "resposta": 0
     }
    ],
    "solucao": "Lucy plays the piano on… **Tuesdays** · On Fridays, Lucy… **swims**",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "localizar informação: dias"
     }
    ]
   },
   {
    "titulo": "Add -s?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentences.",
      "Com he/she o verbo ganha -S. Com I/you/we/they, não."
     ]
    ],
    "dicas": [
     "he/she → verbo + ==s== · I → sem -s",
     "Lucy ==plays== · I ==play=="
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "Lucy ___ soccer on Mondays.",
      "blocos": [
       "play",
       "playing",
       "plays"
      ],
      "resposta": [
       [
        "plays"
       ]
      ],
      "feedback": {
       "play": "Lucy = she → PLAYS."
      }
     },
     {
      "tipo": "montar",
      "frase": "Ben ___ on Fridays.",
      "blocos": [
       "swims",
       "swim",
       "swimming"
      ],
      "resposta": [
       [
        "swims"
       ]
      ],
      "feedback": {
       "swim": "Ben = he → SWIMS."
      }
     },
     {
      "tipo": "montar",
      "frase": "I ___ the piano.",
      "blocos": [
       "playing",
       "play",
       "plays"
      ],
      "resposta": [
       [
        "play"
       ]
      ],
      "feedback": {
       "plays": "With I → PLAY (no -s)."
      }
     }
    ],
    "solucao": "Lucy **plays** soccer on Mondays. Ben **swims** on Fridays. I **play** the piano.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "simple present (he/she + -s)"
     }
    ]
   },
   {
    "titulo": "Always or never?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Choose ALWAYS or NEVER.",
      "ALWAYS = sempre · NEVER = nunca. Veja a semana da Lucy (pista A)."
     ]
    ],
    "dicas": [
     "==always== = sempre · ==never== = nunca",
     "THU is empty → ==never=="
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "Lucy ___ plays on Thursdays.",
      "blocos": [
       "never",
       "always",
       "sometimes"
      ],
      "resposta": [
       [
        "never"
       ]
      ],
      "figura": "📅",
      "feedback": {
       "always": "Look at THU in clue A: nothing! → NEVER."
      }
     },
     {
      "tipo": "montar",
      "frase": "Lucy ___ plays soccer on Mondays.",
      "blocos": [
       "never",
       "always",
       "sometimes"
      ],
      "resposta": [
       [
        "always"
       ]
      ],
      "figura": "⚽",
      "feedback": {
       "never": "Ben says she ALWAYS plays on Mondays."
      }
     }
    ],
    "solucao": "Lucy **never** plays on Thursdays. Lucy **always** plays soccer on Mondays.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "advérbios de frequência"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "On Saturdays, I ",
   "tarefa": "dizer o que faz em um dia da semana.",
   "foco": "Routine & time",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: On Saturdays, I…",
     "Exemplo: On Saturdays, I always play video games."
    ]
   ]
  }
 },
 {
  "id": "b4-semana-d3",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "semana",
  "ordem": 4,
  "tema": "Routine & time",
  "degrau": 3,
  "mes": "2026-10",
  "numero": "#04",
  "titulo": "The Busy Week",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! The music teacher needs a student. Who is it?"
  },
  "evidencias": [
   {
    "id": "A",
    "aba": "A · Note",
    "moldura": "caderno",
    "blocos": [
     {
      "tipo": "meta",
      "texto": "From the music teacher"
     },
     {
      "tipo": "texto",
      "texto": "I need a student who plays the piano on Tuesdays and swims on Fridays."
     }
    ]
   },
   {
    "id": "B",
    "aba": "B · People",
    "blocos": [
     {
      "tipo": "fichas",
      "fichas": [
       {
        "personagem": "lucy",
        "nome": "LUCY",
        "linhas": [
         "soccer: Mon, Wed",
         "piano: Tue",
         "swimming: Fri"
        ]
       },
       {
        "personagem": "mia",
        "nome": "MIA",
        "linhas": [
         "piano: Tue",
         "[[dance|dança]]: Fri"
        ]
       },
       {
        "personagem": "sam",
        "nome": "SAM",
        "linhas": [
         "soccer: Tue",
         "swimming: Fri"
        ]
       }
      ]
     }
    ]
   },
   {
    "id": "C",
    "aba": "C · Audio",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "audio",
      "personagem": "mia",
      "nome": "Mia",
      "meta": "voice message",
      "velocidade": 0.85,
      "fala": "Hi! I'm Mia. I play the piano on Tuesdays. I never swim. I dance on Fridays."
     }
    ]
   }
  ],
  "travas": [
   {
    "titulo": "Who is the student?",
    "tipo": "Evidence",
    "onomatopeia": "GOTCHA!",
    "passos": [
     [
      "🔎",
      "Compare the clues.",
      "Compare as pistas A e B."
     ],
     [
      "👆",
      "Click the person.",
      "Clique no aluno que o professor procura."
     ]
    ],
    "dicas": [
     "The note says: ==piano on Tuesdays== and ==swims on Fridays==.",
     "Check every student in clue B."
    ],
    "partes": [
     {
      "tipo": "escolha",
      "estilo": "pessoas",
      "pergunta": "",
      "opcoes": [
       {
        "personagem": "lucy",
        "texto": "LUCY"
       },
       {
        "personagem": "mia",
        "texto": "MIA"
       },
       {
        "personagem": "sam",
        "texto": "SAM"
       }
      ],
      "resposta": 0,
      "feedback": {
       "1": "Mia dances on Fridays. She never swims.",
       "2": "Sam plays soccer on Tuesdays, not the piano."
      }
     }
    ],
    "solucao": "It's **Lucy**: piano on Tuesdays and swimming on Fridays!",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "cruzar informações"
     }
    ]
   },
   {
    "titulo": "Mia's message",
    "tipo": "Listening",
    "onomatopeia": "YES!",
    "passos": [
     [
      "🎧",
      "Listen to audio C.",
      "Ouça o áudio (pista C). Pode repetir ou abrir o texto."
     ],
     [
      "👆",
      "Answer the questions.",
      "Responda às perguntas."
     ]
    ],
    "dicas": [
     "Listen for ==never== and ==Fridays==.",
     "Mia says: \"I ==never== swim. I ==dance== on Fridays.\""
    ],
    "partes": [
     {
      "tipo": "audio",
      "evidencia": "C"
     },
     {
      "tipo": "escolha",
      "pergunta": "On Fridays, Mia…",
      "opcoes": [
       "swims",
       "dances",
       "plays soccer"
      ],
      "resposta": 1
     },
     {
      "tipo": "escolha",
      "pergunta": "Does Mia swim?",
      "opcoes": [
       "Mia always swims.",
       "Mia swims on Fridays.",
       "Mia never swims."
      ],
      "resposta": 2
     }
    ],
    "solucao": "On Fridays, Mia… **dances** · Does Mia swim? **Mia never swims.**",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "compreensão oral: rotina"
     }
    ]
   },
   {
    "titulo": "Add -s?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentences.",
      "Com he/she o verbo ganha -S. Com they (dois nomes), não."
     ]
    ],
    "dicas": [
     "he/she → +==s== · they → sem -s",
     "Sam and Lucy = they → ==play=="
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "Lucy ___ the piano on Tuesdays.",
      "blocos": [
       "plays",
       "playing",
       "play"
      ],
      "resposta": [
       [
        "plays"
       ]
      ],
      "feedback": {
       "play": "Lucy = she → PLAYS."
      }
     },
     {
      "tipo": "montar",
      "frase": "Mia ___ on Fridays.",
      "blocos": [
       "dances",
       "dancing",
       "dance"
      ],
      "resposta": [
       [
        "dances"
       ]
      ],
      "feedback": {
       "dance": "Mia = she → DANCES."
      }
     },
     {
      "tipo": "montar",
      "frase": "Sam and Lucy ___ soccer.",
      "blocos": [
       "play",
       "playing",
       "plays"
      ],
      "resposta": [
       [
        "play"
       ]
      ],
      "feedback": {
       "plays": "Sam and Lucy = they → PLAY (no -s)."
      }
     }
    ],
    "solucao": "Lucy **plays** the piano on Tuesdays. Mia **dances** on Fridays. Sam and Lucy **play** soccer.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "simple present (he/she × they)"
     }
    ]
   },
   {
    "titulo": "True or false?",
    "tipo": "Escape lock",
    "onomatopeia": "BOOM!",
    "passos": [
     [
      "👀",
      "Read the sentences.",
      "Leia as frases."
     ],
     [
      "👆",
      "Click TRUE or FALSE.",
      "Clique em TRUE (verdadeiro) ou FALSE (falso). Confira nas pistas."
     ]
    ],
    "dicas": [
     "Check clues B and C.",
     "Mia ==never== swims. Lucy plays the piano on ==Tuesdays==."
    ],
    "partes": [
     {
      "tipo": "classificar",
      "categorias": [
       "TRUE",
       "FALSE"
      ],
      "itens": [
       {
        "texto": "Lucy swims on Fridays.",
        "resposta": 0
       },
       {
        "texto": "Mia always swims.",
        "resposta": 1
       },
       {
        "texto": "Sam plays soccer on Tuesdays.",
        "resposta": 0
       },
       {
        "texto": "Lucy plays the piano on Mondays.",
        "resposta": 1
       }
      ]
     }
    ],
    "solucao": "FALSE: \"Mia always swims.\" · \"Lucy plays the piano on Mondays.\"",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "rotina + frequência"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "On Fridays, I ",
   "tarefa": "dizer o que faz em um dia da semana usando always/never.",
   "foco": "Routine & time",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: On Fridays, I…",
     "Exemplo: On Fridays, I never study. I always play."
    ]
   ]
  }
 },
 {
  "id": "b5-piquenique-d1",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "piquenique",
  "ordem": 5,
  "tema": "Food & places",
  "degrau": 1,
  "mes": "2026-10",
  "numero": "#05",
  "titulo": "The School Picnic",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! The school has a [[picnic|piquenique]]. What food is there?"
  },
  "evidencias": [],
  "travas": [
   {
    "titulo": "Picture words",
    "tipo": "Pictures",
    "onomatopeia": "YES!",
    "passos": [
     [
      "👆",
      "Click the right word.",
      "Para cada figura, clique na palavra certa."
     ]
    ],
    "dicas": [
     "==apple== = maçã · ==banana== = banana",
     "==milk== = leite · ==pizza== = pizza"
    ],
    "partes": [
     {
      "tipo": "escolha",
      "figura": "🍎",
      "estilo": "pilulas",
      "opcoes": [
       "apple",
       "banana"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "figura": "🍌",
      "estilo": "pilulas",
      "opcoes": [
       "bread",
       "banana"
      ],
      "resposta": 1
     },
     {
      "tipo": "escolha",
      "figura": "🥛",
      "estilo": "pilulas",
      "opcoes": [
       "milk",
       "water"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "figura": "🍕",
      "estilo": "pilulas",
      "opcoes": [
       "pizza",
       "cake"
      ],
      "resposta": 0
     }
    ],
    "solucao": "🍎 apple · 🍌 banana · 🥛 milk · 🍕 pizza",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "vocabulário: comida"
     }
    ]
   },
   {
    "titulo": "Listen and click",
    "tipo": "Listening",
    "onomatopeia": "BOOM!",
    "passos": [
     [
      "🎧",
      "Listen.",
      "Ouça o áudio. Pode repetir quantas vezes quiser."
     ],
     [
      "👆",
      "Click the answer.",
      "Clique na resposta que combina com o que você ouviu."
     ]
    ],
    "dicas": [
     "==pizza== = 🍕 · ==cake== = 🍰 (bolo)",
     "Toque em 📄 TEXT para ler o áudio."
    ],
    "partes": [
     {
      "tipo": "audio",
      "fala": "I like pizza.",
      "velocidade": 0.8
     },
     {
      "tipo": "escolha",
      "estilo": "figuras",
      "opcoes": [
       {
        "emoji": "🍕"
       },
       {
        "emoji": "🍎"
       }
      ],
      "resposta": 0
     },
     {
      "tipo": "audio",
      "fala": "I like cake.",
      "velocidade": 0.8
     },
     {
      "tipo": "escolha",
      "estilo": "figuras",
      "opcoes": [
       {
        "emoji": "🍌"
       },
       {
        "emoji": "🍰"
       }
      ],
      "resposta": 1
     }
    ],
    "solucao": "\"I like pizza.\" 🍕 · \"I like cake.\" 🍰",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "compreensão oral: comida"
     }
    ]
   },
   {
    "titulo": "Like or don't like?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentence.",
      "👍 = LIKE (gosto) · 👎 = DON'T LIKE (não gosto)."
     ]
    ],
    "dicas": [
     "👍 ==like== = gosto · 👎 ==don't like== = não gosto",
     "I ==don't like== broccoli. 👎"
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "I ___ pizza.",
      "blocos": [
       "don't like",
       "like"
      ],
      "resposta": [
       [
        "like"
       ]
      ],
      "figura": "👍🍕",
      "feedback": {
       "don't like": "Look: 👍 = I LIKE."
      }
     },
     {
      "tipo": "montar",
      "frase": "I ___ broccoli.",
      "blocos": [
       "like",
       "don't like"
      ],
      "resposta": [
       [
        "don't like"
       ]
      ],
      "figura": "👎🥦",
      "feedback": {
       "like": "Look: 👎 = I DON'T LIKE."
      }
     }
    ],
    "solucao": "I **like** pizza. I **don't like** broccoli.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "like / don't like"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "I like ",
   "tarefa": "dizer uma comida de que gosta.",
   "foco": "Food & places",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: I like…",
     "Exemplo: I like pizza."
    ]
   ]
  }
 },
 {
  "id": "b5-piquenique-d2",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "piquenique",
  "ordem": 5,
  "tema": "Food & places",
  "degrau": 2,
  "mes": "2026-10",
  "numero": "#05",
  "titulo": "The School Picnic",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! The school has a [[picnic|piquenique]]. Who likes what?"
  },
  "evidencias": [
   {
    "id": "A",
    "aba": "A · Picnic list",
    "blocos": [
     {
      "tipo": "itens",
      "itens": [
       [
        "🍕",
        "pizza"
       ],
       [
        "🍎",
        "[[apples|maçãs]]"
       ],
       [
        "🥛",
        "[[milk|leite]]"
       ],
       [
        "🍰",
        "[[cake|bolo]]"
       ]
      ]
     }
    ]
   },
   {
    "id": "B",
    "aba": "B · Message",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "perfil",
      "personagem": "sam",
      "nome": "Sam",
      "meta": "message"
     },
     {
      "tipo": "post",
      "texto": "I like pizza and apples. I [[don't like|não gosto de]] milk."
     }
    ]
   },
   {
    "id": "C",
    "aba": "C · Audio",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "audio",
      "personagem": "mia",
      "nome": "Mia",
      "meta": "voice message",
      "velocidade": 0.85,
      "fala": "Hi! I'm Mia. I like cake and milk. I don't like pizza."
     }
    ]
   }
  ],
  "travas": [
   {
    "titulo": "Read and listen",
    "tipo": "Evidence",
    "onomatopeia": "YES!",
    "passos": [
     [
      "👀",
      "Read message B.",
      "Leia a mensagem (pista B)."
     ],
     [
      "🎧",
      "Listen to audio C.",
      "Ouça o áudio (pista C)."
     ],
     [
      "👆",
      "Choose the answers.",
      "Escolha as respostas."
     ]
    ],
    "dicas": [
     "Sam says: \"I like ==pizza and apples==.\"",
     "Mia says: \"I ==don't like pizza==.\""
    ],
    "partes": [
     {
      "tipo": "escolha",
      "pergunta": "Sam likes…",
      "opcoes": [
       "pizza and apples",
       "cake",
       "milk"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "pergunta": "Mia doesn't like…",
      "opcoes": [
       "cake",
       "milk",
       "pizza"
      ],
      "resposta": 2
     }
    ],
    "solucao": "Sam likes… **pizza and apples** · Mia doesn't like… **pizza**",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "localizar informação: gostos"
     }
    ]
   },
   {
    "titulo": "Like, likes or don't like?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentences.",
      "I like / I don't like · com he/she: likes."
     ]
    ],
    "dicas": [
     "I ==like== · I ==don't like== · he/she ==likes==",
     "Sam = he → ==likes=="
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "I ___ apples.",
      "blocos": [
       "likes",
       "like",
       "don't like"
      ],
      "resposta": [
       [
        "like"
       ]
      ],
      "figura": "👍🍎"
     },
     {
      "tipo": "montar",
      "frase": "I ___ milk.",
      "blocos": [
       "don't like",
       "likes",
       "like"
      ],
      "resposta": [
       [
        "don't like"
       ]
      ],
      "figura": "👎🥛",
      "feedback": {
       "like": "Look: 👎 = I DON'T LIKE."
      }
     },
     {
      "tipo": "montar",
      "frase": "Sam ___ pizza.",
      "blocos": [
       "don't like",
       "like",
       "likes"
      ],
      "resposta": [
       [
        "likes"
       ]
      ],
      "figura": "🍕",
      "feedback": {
       "like": "Sam = he → LIKES (with -s)."
      }
     }
    ],
    "solucao": "I **like** apples. I **don't like** milk. Sam **likes** pizza.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "like / don't like / likes"
     }
    ]
   },
   {
    "titulo": "Food or drink?",
    "tipo": "Sort",
    "onomatopeia": "POW!",
    "passos": [
     [
      "✋",
      "Drag the words to the boxes.",
      "Separe: comida (FOOD) ou bebida (DRINK). Arraste ou toque na palavra."
     ]
    ],
    "dicas": [
     "==drink== = bebida: milk, water, juice",
     "==food== = comida: pizza, apple, cake"
    ],
    "partes": [
     {
      "tipo": "separar",
      "caixas": [
       "FOOD 🍽️",
       "DRINK 🥤"
      ],
      "itens": [
       {
        "texto": "pizza",
        "resposta": 0
       },
       {
        "texto": "water",
        "resposta": 1
       },
       {
        "texto": "apple",
        "resposta": 0
       },
       {
        "texto": "juice",
        "resposta": 1
       },
       {
        "texto": "cake",
        "resposta": 0
       },
       {
        "texto": "milk",
        "resposta": 1
       }
      ]
     }
    ],
    "solucao": "**FOOD**: pizza, apple, cake · **DRINK**: water, juice, milk",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "vocabulário: comida e bebida"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "I like ",
   "tarefa": "dizer do que gosta e do que não gosta.",
   "foco": "Food & places",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: I like…",
     "Exemplo: I like apples. I don't like milk."
    ]
   ]
  }
 },
 {
  "id": "b5-piquenique-d3",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "piquenique",
  "ordem": 5,
  "tema": "Food & places",
  "degrau": 3,
  "mes": "2026-10",
  "numero": "#05",
  "titulo": "The School Picnic",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! Someone [[brought|trouxe]] a cake to the picnic. Who?"
  },
  "evidencias": [
   {
    "id": "A",
    "aba": "A · Note",
    "moldura": "caderno",
    "blocos": [
     {
      "tipo": "meta",
      "texto": "On the picnic table"
     },
     {
      "tipo": "texto",
      "texto": "I [[brought|trouxe]] the cake! I like [[sweet|doce]] food. I don't like milk."
     }
    ]
   },
   {
    "id": "B",
    "aba": "B · People",
    "blocos": [
     {
      "tipo": "fichas",
      "fichas": [
       {
        "personagem": "mia",
        "nome": "MIA",
        "linhas": [
         "likes: cake, milk"
        ]
       },
       {
        "personagem": "sam",
        "nome": "SAM",
        "linhas": [
         "likes: pizza, cake",
         "doesn't like: milk"
        ]
       },
       {
        "personagem": "lucy",
        "nome": "LUCY",
        "linhas": [
         "likes: apples",
         "doesn't like: cake"
        ]
       }
      ]
     }
    ]
   },
   {
    "id": "C",
    "aba": "C · Audio",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "audio",
      "personagem": "rosa",
      "nome": "Rosa",
      "meta": "voice message",
      "velocidade": 0.85,
      "fala": "Hello! The picnic is on Saturday. Please bring water, not soda. And remember: Lucy doesn't like cake!"
     }
    ]
   }
  ],
  "travas": [
   {
    "titulo": "Who brought the cake?",
    "tipo": "Evidence",
    "onomatopeia": "GOTCHA!",
    "passos": [
     [
      "🔎",
      "Compare the clues.",
      "Compare as pistas A e B."
     ],
     [
      "👆",
      "Click the person.",
      "Clique em quem trouxe o bolo."
     ]
    ],
    "dicas": [
     "The note says: likes ==cake==, doesn't like ==milk==.",
     "Mia likes milk. Lucy doesn't like cake."
    ],
    "partes": [
     {
      "tipo": "escolha",
      "estilo": "pessoas",
      "pergunta": "",
      "opcoes": [
       {
        "personagem": "lucy",
        "texto": "LUCY"
       },
       {
        "personagem": "mia",
        "texto": "MIA"
       },
       {
        "personagem": "sam",
        "texto": "SAM"
       }
      ],
      "resposta": 2,
      "feedback": {
       "0": "Lucy doesn't like cake.",
       "1": "Mia likes milk. The note says: \"I don't like milk.\""
      }
     }
    ],
    "solucao": "It's **Sam**: he likes cake and doesn't like milk!",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "cruzar informações"
     }
    ]
   },
   {
    "titulo": "Rosa's message",
    "tipo": "Listening",
    "onomatopeia": "YES!",
    "passos": [
     [
      "🎧",
      "Listen to audio C.",
      "Ouça o áudio (pista C). Pode repetir ou abrir o texto."
     ],
     [
      "👆",
      "Answer the questions.",
      "Responda às perguntas."
     ]
    ],
    "dicas": [
     "Listen for a day and a drink.",
     "Rosa says: \"on ==Saturday==\" and \"bring ==water==\""
    ],
    "partes": [
     {
      "tipo": "audio",
      "evidencia": "C"
     },
     {
      "tipo": "escolha",
      "pergunta": "The picnic is…",
      "opcoes": [
       "on Friday",
       "on Sunday",
       "on Saturday"
      ],
      "resposta": 2
     },
     {
      "tipo": "escolha",
      "pergunta": "Please bring…",
      "opcoes": [
       "soda",
       "water",
       "milk"
      ],
      "resposta": 1
     }
    ],
    "solucao": "The picnic is… **on Saturday** · Please bring… **water**",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "compreensão oral: comida e dias"
     }
    ]
   },
   {
    "titulo": "Likes or doesn't?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentences.",
      "he/she: likes / doesn't like · I/we/they: like / don't like."
     ]
    ],
    "dicas": [
     "he/she → ==likes / doesn't like==",
     "we → ==like=="
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "Sam ___ cake.",
      "blocos": [
       "likes",
       "like",
       "don't like"
      ],
      "resposta": [
       [
        "likes"
       ]
      ],
      "feedback": {
       "like": "Sam = he → LIKES."
      }
     },
     {
      "tipo": "montar",
      "frase": "Lucy ___ like cake.",
      "blocos": [
       "doesn't",
       "isn't",
       "don't"
      ],
      "resposta": [
       [
        "doesn't"
       ]
      ],
      "feedback": {
       "don't": "Lucy = she → DOESN'T."
      }
     },
     {
      "tipo": "montar",
      "frase": "We ___ pizza.",
      "blocos": [
       "doesn't",
       "likes",
       "like"
      ],
      "resposta": [
       [
        "like"
       ]
      ],
      "feedback": {
       "likes": "With WE → LIKE (no -s)."
      }
     }
    ],
    "solucao": "Sam **likes** cake. Lucy **doesn't** like cake. We **like** pizza.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "like/likes/doesn't like"
     }
    ]
   },
   {
    "titulo": "True or false?",
    "tipo": "Escape lock",
    "onomatopeia": "BOOM!",
    "passos": [
     [
      "👀",
      "Read the sentences.",
      "Leia as frases."
     ],
     [
      "👆",
      "Click TRUE or FALSE.",
      "Clique em TRUE (verdadeiro) ou FALSE (falso). Confira nas pistas."
     ]
    ],
    "dicas": [
     "Check all the clues.",
     "Lucy ==doesn't like== cake. Mia ==likes== milk."
    ],
    "partes": [
     {
      "tipo": "classificar",
      "categorias": [
       "TRUE",
       "FALSE"
      ],
      "itens": [
       {
        "texto": "Sam brought the cake.",
        "resposta": 0
       },
       {
        "texto": "Lucy likes cake.",
        "resposta": 1
       },
       {
        "texto": "The picnic is on Saturday.",
        "resposta": 0
       },
       {
        "texto": "Mia doesn't like milk.",
        "resposta": 1
       }
      ]
     }
    ],
    "solucao": "FALSE: \"Lucy likes cake.\" · \"Mia doesn't like milk.\"",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "gostos + comida"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "For the picnic, I ",
   "tarefa": "dizer o que levaria ao piquenique e por quê.",
   "foco": "Food & places",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: For the picnic, I…",
     "Exemplo: For the picnic, I bring apples. I like apples."
    ]
   ]
  }
 },
 {
  "id": "b6-cidade-d1",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "cidade",
  "ordem": 6,
  "tema": "Food & places",
  "degrau": 1,
  "mes": "2026-10",
  "numero": "#06",
  "titulo": "Lost in Town",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! Let's learn the [[places|lugares]] in town!"
  },
  "evidencias": [],
  "travas": [
   {
    "titulo": "Picture words",
    "tipo": "Pictures",
    "onomatopeia": "YES!",
    "passos": [
     [
      "👆",
      "Click the right word.",
      "Para cada figura, clique na palavra certa."
     ]
    ],
    "dicas": [
     "==school== = escola · ==hospital== = hospital",
     "==park== = parque · ==library== = biblioteca"
    ],
    "partes": [
     {
      "tipo": "escolha",
      "figura": "🏫",
      "estilo": "pilulas",
      "opcoes": [
       "school",
       "park"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "figura": "🏥",
      "estilo": "pilulas",
      "opcoes": [
       "hospital",
       "library"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "figura": "🌳",
      "estilo": "pilulas",
      "opcoes": [
       "supermarket",
       "park"
      ],
      "resposta": 1
     },
     {
      "tipo": "escolha",
      "figura": "📚",
      "estilo": "pilulas",
      "opcoes": [
       "library",
       "hospital"
      ],
      "resposta": 0
     }
    ],
    "solucao": "🏫 school · 🏥 hospital · 🌳 park · 📚 library",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "vocabulário: lugares"
     }
    ]
   },
   {
    "titulo": "Listen and click",
    "tipo": "Listening",
    "onomatopeia": "BOOM!",
    "passos": [
     [
      "🎧",
      "Listen.",
      "Ouça o áudio. Pode repetir quantas vezes quiser."
     ],
     [
      "👆",
      "Click the answer.",
      "Clique na resposta que combina com o que você ouviu."
     ]
    ],
    "dicas": [
     "==park== = 🌳 · ==library== = 📚",
     "Toque em 📄 TEXT para ler o áudio."
    ],
    "partes": [
     {
      "tipo": "audio",
      "fala": "Go to the park.",
      "velocidade": 0.8
     },
     {
      "tipo": "escolha",
      "estilo": "figuras",
      "opcoes": [
       {
        "emoji": "🌳"
       },
       {
        "emoji": "🏥"
       }
      ],
      "resposta": 0
     },
     {
      "tipo": "audio",
      "fala": "The library is open.",
      "velocidade": 0.8
     },
     {
      "tipo": "escolha",
      "estilo": "figuras",
      "opcoes": [
       {
        "emoji": "🏫"
       },
       {
        "emoji": "📚"
       }
      ],
      "resposta": 1
     }
    ],
    "solucao": "\"Go to the park.\" 🌳 · \"The library is open.\" 📚",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "compreensão oral: lugares"
     }
    ]
   },
   {
    "titulo": "Is or are?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete with IS or ARE.",
      "There is = há (um) · There are = há (dois ou mais)."
     ]
    ],
    "dicas": [
     "1 → there ==is== · 2 ou mais → there ==are==",
     "two shops → there ==are=="
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "There ___ a park.",
      "blocos": [
       "are",
       "is"
      ],
      "resposta": [
       [
        "is"
       ]
      ],
      "figura": "🌳",
      "feedback": {
       "are": "A park = 1 → THERE IS."
      }
     },
     {
      "tipo": "montar",
      "frase": "There ___ two shops.",
      "blocos": [
       "are",
       "is"
      ],
      "resposta": [
       [
        "are"
       ]
      ],
      "figura": "🏪🏪",
      "feedback": {
       "is": "Two shops = 2 → THERE ARE."
      }
     }
    ],
    "solucao": "There **is** a park. There **are** two shops.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "there is / there are"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "In my city, there is ",
   "tarefa": "dizer um lugar que existe na sua cidade.",
   "foco": "Food & places",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: In my city, there is…",
     "Exemplo: In my city, there is a big park."
    ]
   ]
  }
 },
 {
  "id": "b6-cidade-d2",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "cidade",
  "ordem": 6,
  "tema": "Food & places",
  "degrau": 2,
  "mes": "2026-10",
  "numero": "#06",
  "titulo": "Lost in Town",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! Ben is [[lost|perdido]] in town. Help him!"
  },
  "evidencias": [
   {
    "id": "A",
    "aba": "A · Map",
    "blocos": [
     {
      "tipo": "itens",
      "itens": [
       [
        "🏫",
        "school"
       ],
       [
        "🌳",
        "park — [[next to|ao lado de]] the school"
       ],
       [
        "🏥",
        "hospital"
       ],
       [
        "📚",
        "library — [[near|perto de]] the park"
       ]
      ]
     }
    ]
   },
   {
    "id": "B",
    "aba": "B · Message",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "perfil",
      "personagem": "ben",
      "nome": "Ben",
      "meta": "message"
     },
     {
      "tipo": "post",
      "texto": "I'm [[lost|perdido]]! I'm next to the school. There is a big park here. Where is the library?"
     }
    ]
   },
   {
    "id": "C",
    "aba": "C · Audio",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "audio",
      "personagem": "paulo",
      "nome": "Mr. Paulo",
      "meta": "voice message",
      "velocidade": 0.85,
      "fala": "Hello, Ben! The library is near the park. There are two shops next to the library."
     }
    ]
   }
  ],
  "travas": [
   {
    "titulo": "Read and listen",
    "tipo": "Evidence",
    "onomatopeia": "YES!",
    "passos": [
     [
      "👀",
      "Read message B.",
      "Leia a mensagem (pista B)."
     ],
     [
      "🎧",
      "Listen to audio C.",
      "Ouça o áudio (pista C)."
     ],
     [
      "👆",
      "Choose the answers.",
      "Escolha as respostas."
     ]
    ],
    "dicas": [
     "Ben says: \"I'm ==next to the school==.\"",
     "Paulo says: \"The library is ==near the park==.\""
    ],
    "partes": [
     {
      "tipo": "escolha",
      "pergunta": "Where is Ben?",
      "opcoes": [
       "at the hospital",
       "next to the school",
       "in the library"
      ],
      "resposta": 1
     },
     {
      "tipo": "escolha",
      "pergunta": "Where is the library?",
      "opcoes": [
       "near the park",
       "next to the hospital",
       "in the school"
      ],
      "resposta": 0
     }
    ],
    "solucao": "Where is Ben? **next to the school** · Where is the library? **near the park**",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "localizar informação: lugares"
     }
    ]
   },
   {
    "titulo": "There is or there are?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentences.",
      "There is = há (um) · There are = há (dois ou mais)."
     ]
    ],
    "dicas": [
     "1 → there ==is== · 2+ → there ==are==",
     "two shops → ==are=="
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "There ___ a big park.",
      "blocos": [
       "is",
       "am",
       "are"
      ],
      "resposta": [
       [
        "is"
       ]
      ],
      "figura": "🌳",
      "feedback": {
       "are": "A big park = 1 → IS."
      }
     },
     {
      "tipo": "montar",
      "frase": "There ___ two shops.",
      "blocos": [
       "are",
       "am",
       "is"
      ],
      "resposta": [
       [
        "are"
       ]
      ],
      "figura": "🏪🏪",
      "feedback": {
       "is": "Two shops = 2 → ARE."
      }
     },
     {
      "tipo": "montar",
      "frase": "There ___ a hospital in my city.",
      "blocos": [
       "be",
       "is",
       "are"
      ],
      "resposta": [
       [
        "is"
       ]
      ],
      "figura": "🏥",
      "feedback": {
       "are": "A hospital = 1 → IS."
      }
     }
    ],
    "solucao": "There **is** a big park. There **are** two shops. There **is** a hospital in my city.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "there is / there are"
     }
    ]
   },
   {
    "titulo": "Where is it?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Look at map A.",
      "Olhe o mapa (pista A) e complete: next to (ao lado de) ou near (perto de)."
     ]
    ],
    "dicas": [
     "==next to== = ao lado de · ==near== = perto de",
     "Map A: park — ==next to== the school"
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "The park is ___ the school.",
      "blocos": [
       "in",
       "next to",
       "on"
      ],
      "resposta": [
       [
        "next to"
       ]
      ],
      "feedback": {
       "in": "Look at map A: the park is NEXT TO the school."
      }
     },
     {
      "tipo": "montar",
      "frase": "The library is ___ the park.",
      "blocos": [
       "in",
       "near",
       "under"
      ],
      "resposta": [
       [
        "near"
       ]
      ],
      "feedback": {
       "under": "Look at map A: the library is NEAR the park."
      }
     }
    ],
    "solucao": "The park is **next to** the school. The library is **near** the park.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "preposições de lugar"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "In my city, there is ",
   "tarefa": "dizer o que existe na sua cidade e onde fica.",
   "foco": "Food & places",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: In my city, there is…",
     "Exemplo: In my city, there is a park near my school."
    ]
   ]
  }
 },
 {
  "id": "b6-cidade-d3",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "cidade",
  "ordem": 6,
  "tema": "Food & places",
  "degrau": 3,
  "mes": "2026-10",
  "numero": "#06",
  "titulo": "Lost in Town",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! Max the dog is [[lost|perdido]]. Where is he?"
  },
  "evidencias": [
   {
    "id": "A",
    "aba": "A · Map",
    "blocos": [
     {
      "tipo": "itens",
      "itens": [
       [
        "🏫",
        "school"
       ],
       [
        "🌳",
        "park — next to the school"
       ],
       [
        "📚",
        "library — near the park"
       ],
       [
        "🏪",
        "supermarket — next to the hospital"
       ],
       [
        "🏥",
        "hospital"
       ]
      ]
     }
    ]
   },
   {
    "id": "B",
    "aba": "B · People",
    "blocos": [
     {
      "tipo": "fichas",
      "fichas": [
       {
        "personagem": "sam",
        "nome": "SAM",
        "linhas": [
         "I saw a dog next to the school."
        ]
       },
       {
        "personagem": "mia",
        "nome": "MIA",
        "linhas": [
         "The dog is not in the park."
        ]
       },
       {
        "personagem": "lucy",
        "nome": "LUCY",
        "linhas": [
         "There is a dog near the park, in a building with books."
        ]
       }
      ]
     }
    ]
   },
   {
    "id": "C",
    "aba": "C · Audio",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "audio",
      "personagem": "rosa",
      "nome": "Rosa",
      "meta": "voice message",
      "velocidade": 0.85,
      "fala": "Max is our dog. He loves books! He is not at the supermarket."
     }
    ]
   }
  ],
  "travas": [
   {
    "titulo": "Where is Max?",
    "tipo": "Evidence",
    "onomatopeia": "GOTCHA!",
    "passos": [
     [
      "🔎",
      "Compare the clues.",
      "Compare as pistas A e B."
     ],
     [
      "👆",
      "Click the place.",
      "Clique no lugar onde o Max está."
     ]
    ],
    "dicas": [
     "Lucy says: \"a building with ==books==\".",
     "A building with books = 📚"
    ],
    "partes": [
     {
      "tipo": "escolha",
      "estilo": "figuras",
      "pergunta": "",
      "opcoes": [
       {
        "emoji": "🌳",
        "texto": "park"
       },
       {
        "emoji": "📚",
        "texto": "library"
       },
       {
        "emoji": "🏪",
        "texto": "supermarket"
       }
      ],
      "resposta": 1,
      "feedback": {
       "0": "Mia says the dog is not in the park.",
       "2": "Rosa says Max is not at the supermarket."
      }
     }
    ],
    "solucao": "Max is in the **library**: near the park, with books!",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "cruzar informações"
     }
    ]
   },
   {
    "titulo": "Rosa's message",
    "tipo": "Listening",
    "onomatopeia": "YES!",
    "passos": [
     [
      "🎧",
      "Listen to audio C.",
      "Ouça o áudio (pista C). Pode repetir ou abrir o texto."
     ],
     [
      "👆",
      "Answer the questions.",
      "Responda às perguntas."
     ]
    ],
    "dicas": [
     "Listen for ==loves== and ==not==.",
     "Rosa says: \"He loves ==books==. He is not at the ==supermarket==.\""
    ],
    "partes": [
     {
      "tipo": "audio",
      "evidencia": "C"
     },
     {
      "tipo": "escolha",
      "pergunta": "Max loves…",
      "opcoes": [
       "the park",
       "food",
       "books"
      ],
      "resposta": 2
     },
     {
      "tipo": "escolha",
      "pergunta": "Max is not…",
      "opcoes": [
       "at the supermarket",
       "near the park",
       "in town"
      ],
      "resposta": 0
     }
    ],
    "solucao": "Max loves… **books** · Max is not… **at the supermarket**",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "compreensão oral: lugares"
     }
    ]
   },
   {
    "titulo": "Places in town",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentences.",
      "Complete com is/are e com a preposição certa."
     ]
    ],
    "dicas": [
     "1 → ==is== · 2+ → ==are==",
     "Map A: park — ==next to== the school"
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "There ___ a library near the park.",
      "blocos": [
       "is",
       "am",
       "are"
      ],
      "resposta": [
       [
        "is"
       ]
      ],
      "feedback": {
       "are": "A library = 1 → IS."
      }
     },
     {
      "tipo": "montar",
      "frase": "There ___ two dogs in the park.",
      "blocos": [
       "are",
       "is",
       "am"
      ],
      "resposta": [
       [
        "are"
       ]
      ],
      "feedback": {
       "is": "Two dogs = 2 → ARE."
      }
     },
     {
      "tipo": "montar",
      "frase": "The park is ___ the school.",
      "blocos": [
       "next to",
       "on",
       "under"
      ],
      "resposta": [
       [
        "next to"
       ]
      ],
      "feedback": {
       "under": "Look at map A: NEXT TO the school."
      }
     }
    ],
    "solucao": "There **is** a library near the park. There **are** two dogs in the park. The park is **next to** the school.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "there is/are + preposições"
     }
    ]
   },
   {
    "titulo": "True or false?",
    "tipo": "Escape lock",
    "onomatopeia": "BOOM!",
    "passos": [
     [
      "👀",
      "Read the sentences.",
      "Leia as frases."
     ],
     [
      "👆",
      "Click TRUE or FALSE.",
      "Clique em TRUE (verdadeiro) ou FALSE (falso). Confira nas pistas."
     ]
    ],
    "dicas": [
     "Check map A and clue C.",
     "The supermarket is next to the ==hospital==."
    ],
    "partes": [
     {
      "tipo": "classificar",
      "categorias": [
       "TRUE",
       "FALSE"
      ],
      "itens": [
       {
        "texto": "The library is near the park.",
        "resposta": 0
       },
       {
        "texto": "The supermarket is next to the school.",
        "resposta": 1
       },
       {
        "texto": "There is a hospital in town.",
        "resposta": 0
       },
       {
        "texto": "Max is at the supermarket.",
        "resposta": 1
       }
      ]
     }
    ],
    "solucao": "FALSE: \"The supermarket is next to the school.\" · \"Max is at the supermarket.\"",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "lugares + there is"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "In my city, there is ",
   "tarefa": "dizer o que existe na sua cidade e onde fica.",
   "foco": "Food & places",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: In my city, there is…",
     "Exemplo: In my city, there is a library next to the school."
    ]
   ]
  }
 },
 {
  "id": "b7-talentos-d1",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "talentos",
  "ordem": 7,
  "tema": "Actions & abilities",
  "degrau": 1,
  "mes": "2026-10",
  "numero": "#07",
  "titulo": "The Talent Show",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! The school has a [[talent show|show de talentos]]. What can they do?"
  },
  "evidencias": [],
  "travas": [
   {
    "titulo": "Picture words",
    "tipo": "Pictures",
    "onomatopeia": "YES!",
    "passos": [
     [
      "👆",
      "Click the right word.",
      "Para cada figura, clique na palavra certa."
     ]
    ],
    "dicas": [
     "==swim== = nadar · ==sing== = cantar",
     "==dance== = dançar · ==run== = correr"
    ],
    "partes": [
     {
      "tipo": "escolha",
      "figura": "🏊",
      "estilo": "pilulas",
      "opcoes": [
       "swim",
       "sing"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "figura": "🎤",
      "estilo": "pilulas",
      "opcoes": [
       "dance",
       "sing"
      ],
      "resposta": 1
     },
     {
      "tipo": "escolha",
      "figura": "💃",
      "estilo": "pilulas",
      "opcoes": [
       "dance",
       "run"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "figura": "🏃",
      "estilo": "pilulas",
      "opcoes": [
       "swim",
       "run"
      ],
      "resposta": 1
     }
    ],
    "solucao": "🏊 swim · 🎤 sing · 💃 dance · 🏃 run",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "vocabulário: verbos de ação"
     }
    ]
   },
   {
    "titulo": "Listen and click",
    "tipo": "Listening",
    "onomatopeia": "BOOM!",
    "passos": [
     [
      "🎧",
      "Listen.",
      "Ouça o áudio. Pode repetir quantas vezes quiser."
     ],
     [
      "👆",
      "Click the answer.",
      "Clique na resposta que combina com o que você ouviu."
     ]
    ],
    "dicas": [
     "==sing== = 🎤 · ==dance== = 💃",
     "Toque em 📄 TEXT para ler o áudio."
    ],
    "partes": [
     {
      "tipo": "audio",
      "fala": "I can sing.",
      "velocidade": 0.8
     },
     {
      "tipo": "escolha",
      "estilo": "figuras",
      "opcoes": [
       {
        "emoji": "🎤"
       },
       {
        "emoji": "🏊"
       }
      ],
      "resposta": 0
     },
     {
      "tipo": "audio",
      "fala": "I can dance.",
      "velocidade": 0.8
     },
     {
      "tipo": "escolha",
      "estilo": "figuras",
      "opcoes": [
       {
        "emoji": "🏃"
       },
       {
        "emoji": "💃"
       }
      ],
      "resposta": 1
     }
    ],
    "solucao": "\"I can sing.\" 🎤 · \"I can dance.\" 💃",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "compreensão oral: verbos de ação"
     }
    ]
   },
   {
    "titulo": "Can or can't?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete with CAN or CAN'T.",
      "CAN = consegue/sabe · CAN'T = não consegue/não sabe."
     ]
    ],
    "dicas": [
     "==can== = consegue · ==can't== = não consegue",
     "A dog ==can't== play the guitar. 🐶"
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "A fish ___ swim.",
      "blocos": [
       "can",
       "can't"
      ],
      "resposta": [
       [
        "can"
       ]
      ],
      "figura": "🐟",
      "feedback": {
       "can't": "Fish swim! → CAN."
      }
     },
     {
      "tipo": "montar",
      "frase": "A dog ___ play the guitar.",
      "blocos": [
       "can't",
       "can"
      ],
      "resposta": [
       [
        "can't"
       ]
      ],
      "figura": "🐶🎸",
      "feedback": {
       "can": "Dogs don't play the guitar! → CAN'T."
      }
     }
    ],
    "solucao": "A fish **can** swim. A dog **can't** play the guitar.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "can / can't"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "I can ",
   "tarefa": "dizer algo que você sabe fazer.",
   "foco": "Actions & abilities",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: I can…",
     "Exemplo: I can swim."
    ]
   ]
  }
 },
 {
  "id": "b7-talentos-d2",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "talentos",
  "ordem": 7,
  "tema": "Actions & abilities",
  "degrau": 2,
  "mes": "2026-10",
  "numero": "#07",
  "titulo": "The Talent Show",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! The school has a [[talent show|show de talentos]]. Read the clues!"
  },
  "evidencias": [
   {
    "id": "A",
    "aba": "A · Poster",
    "blocos": [
     {
      "tipo": "manchete",
      "texto": "TALENT SHOW!"
     },
     {
      "tipo": "itens",
      "itens": [
       [
        "🎤",
        "Mia — sing"
       ],
       [
        "💃",
        "Lucy — dance"
       ],
       [
        "🎸",
        "Sam — play the [[guitar|violão]]"
       ]
      ]
     }
    ]
   },
   {
    "id": "B",
    "aba": "B · Message",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "perfil",
      "personagem": "ben",
      "nome": "Ben",
      "meta": "message"
     },
     {
      "tipo": "post",
      "texto": "I can't sing and I can't dance. But I can swim [[fast|rápido]]!"
     }
    ]
   },
   {
    "id": "C",
    "aba": "C · Audio",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "audio",
      "personagem": "mia",
      "nome": "Mia",
      "meta": "voice message",
      "velocidade": 0.85,
      "fala": "Hi! I can sing, but I can't play the guitar. Sam can play the guitar very well."
     }
    ]
   }
  ],
  "travas": [
   {
    "titulo": "Read and listen",
    "tipo": "Evidence",
    "onomatopeia": "YES!",
    "passos": [
     [
      "👀",
      "Read message B.",
      "Leia a mensagem (pista B)."
     ],
     [
      "🎧",
      "Listen to audio C.",
      "Ouça o áudio (pista C)."
     ],
     [
      "👆",
      "Choose the answers.",
      "Escolha as respostas."
     ]
    ],
    "dicas": [
     "Ben says: \"I can ==swim== fast!\"",
     "Mia says: \"==Sam== can play the guitar.\""
    ],
    "partes": [
     {
      "tipo": "escolha",
      "pergunta": "What can Ben do?",
      "opcoes": [
       "dance",
       "swim",
       "sing"
      ],
      "resposta": 1
     },
     {
      "tipo": "escolha",
      "pergunta": "Who can play the guitar?",
      "opcoes": [
       "Ben",
       "Sam",
       "Mia"
      ],
      "resposta": 1
     }
    ],
    "solucao": "What can Ben do? **swim** · Who can play the guitar? **Sam**",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "localizar informação"
     }
    ]
   },
   {
    "titulo": "Can or can't?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentences.",
      "CAN = consegue · CAN'T = não consegue. CAN nunca ganha -s."
     ]
    ],
    "dicas": [
     "==can== / ==can't== (nunca \"cans\")",
     "Ben ==can't== dance."
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "Mia ___ sing.",
      "blocos": [
       "cans",
       "can",
       "can't"
      ],
      "resposta": [
       [
        "can"
       ]
      ],
      "figura": "🎤",
      "feedback": {
       "cans": "CAN never takes -s: Mia CAN."
      }
     },
     {
      "tipo": "montar",
      "frase": "Ben ___ dance.",
      "blocos": [
       "can",
       "can't",
       "cans"
      ],
      "resposta": [
       [
        "can't"
       ]
      ],
      "figura": "💃",
      "feedback": {
       "can": "Ben says: I CAN'T dance."
      }
     },
     {
      "tipo": "montar",
      "frase": "Mia ___ play the guitar.",
      "blocos": [
       "does",
       "can't",
       "can"
      ],
      "resposta": [
       [
        "can't"
       ]
      ],
      "figura": "🎸",
      "feedback": {
       "can": "Mia says: I CAN'T play the guitar."
      }
     }
    ],
    "solucao": "Mia **can** sing. Ben **can't** dance. Mia **can't** play the guitar.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "can / can't"
     }
    ]
   },
   {
    "titulo": "Yes or no?",
    "tipo": "Questions",
    "onomatopeia": "POW!",
    "passos": [
     [
      "👆",
      "Choose the answers.",
      "Escolha a resposta curta certa: Yes, he can / No, he can't."
     ]
    ],
    "dicas": [
     "Short answer: ==Yes, he can.== / ==No, he can't.==",
     "Ben can't sing → ==No, he can't.=="
    ],
    "partes": [
     {
      "tipo": "escolha",
      "pergunta": "Can Sam play the guitar?",
      "opcoes": [
       "Yes, he can.",
       "No, he can't.",
       "Yes, he is."
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "pergunta": "Can Ben sing?",
      "opcoes": [
       "Yes, he can.",
       "No, he can't.",
       "No, he isn't."
      ],
      "resposta": 1
     }
    ],
    "solucao": "Sam? **Yes, he can.** · Ben? **No, he can't.**",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "can (respostas curtas)"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "I can ",
   "tarefa": "dizer o que você sabe e o que não sabe fazer.",
   "foco": "Actions & abilities",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: I can…",
     "Exemplo: I can run fast. I can't sing."
    ]
   ]
  }
 },
 {
  "id": "b7-talentos-d3",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "talentos",
  "ordem": 7,
  "tema": "Actions & abilities",
  "degrau": 3,
  "mes": "2026-10",
  "numero": "#07",
  "titulo": "The Talent Show",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! There is a [[mystery act|atração secreta]] in the show. Who is it?"
  },
  "evidencias": [
   {
    "id": "A",
    "aba": "A · Note",
    "moldura": "caderno",
    "blocos": [
     {
      "tipo": "meta",
      "texto": "MYSTERY ACT"
     },
     {
      "tipo": "texto",
      "texto": "I can sing and I can play the guitar. I can't dance."
     }
    ]
   },
   {
    "id": "B",
    "aba": "B · People",
    "blocos": [
     {
      "tipo": "fichas",
      "fichas": [
       {
        "personagem": "mia",
        "nome": "MIA",
        "linhas": [
         "can: sing",
         "can't: play the guitar"
        ]
       },
       {
        "personagem": "sam",
        "nome": "SAM",
        "linhas": [
         "can: play the guitar, sing",
         "can't: dance"
        ]
       },
       {
        "personagem": "lucy",
        "nome": "LUCY",
        "linhas": [
         "can: dance, sing",
         "can't: play the guitar"
        ]
       }
      ]
     }
    ]
   },
   {
    "id": "C",
    "aba": "C · Audio",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "audio",
      "personagem": "max",
      "nome": "Coach Max",
      "meta": "voice message",
      "velocidade": 0.85,
      "fala": "The show is on Friday at seven o'clock. Lucy can dance very well, but she can't come on Friday."
     }
    ]
   }
  ],
  "travas": [
   {
    "titulo": "Who is the mystery act?",
    "tipo": "Evidence",
    "onomatopeia": "GOTCHA!",
    "passos": [
     [
      "🔎",
      "Compare the clues.",
      "Compare as pistas A e B."
     ],
     [
      "👆",
      "Click the person.",
      "Clique em quem é a atração secreta."
     ]
    ],
    "dicas": [
     "The note says: can ==sing==, can ==play the guitar==, can't ==dance==.",
     "Check every student in clue B."
    ],
    "partes": [
     {
      "tipo": "escolha",
      "estilo": "pessoas",
      "pergunta": "",
      "opcoes": [
       {
        "personagem": "lucy",
        "texto": "LUCY"
       },
       {
        "personagem": "sam",
        "texto": "SAM"
       },
       {
        "personagem": "mia",
        "texto": "MIA"
       }
      ],
      "resposta": 1,
      "feedback": {
       "0": "Lucy can't play the guitar, and she CAN dance.",
       "2": "Mia can't play the guitar."
      }
     }
    ],
    "solucao": "It's **Sam**: he can sing and play the guitar, but he can't dance!",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "cruzar informações"
     }
    ]
   },
   {
    "titulo": "Coach Max's message",
    "tipo": "Listening",
    "onomatopeia": "YES!",
    "passos": [
     [
      "🎧",
      "Listen to audio C.",
      "Ouça o áudio (pista C). Pode repetir ou abrir o texto."
     ],
     [
      "👆",
      "Answer the questions.",
      "Responda às perguntas."
     ]
    ],
    "dicas": [
     "Listen for a day and a time.",
     "Max says: \"Lucy ==can't come== on Friday.\""
    ],
    "partes": [
     {
      "tipo": "audio",
      "evidencia": "C"
     },
     {
      "tipo": "escolha",
      "pergunta": "The show is…",
      "opcoes": [
       "on Friday at seven",
       "on Monday at seven",
       "on Friday at nine"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "pergunta": "Who can't come on Friday?",
      "opcoes": [
       "Mia",
       "Lucy",
       "Sam"
      ],
      "resposta": 1
     }
    ],
    "solucao": "The show is… **on Friday at seven** · Who can't come on Friday? **Lucy**",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "compreensão oral: can/can't"
     }
    ]
   },
   {
    "titulo": "Can or can't?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentences.",
      "CAN = consegue · CAN'T = não consegue. Confira as fichas (pista B)."
     ]
    ],
    "dicas": [
     "==can== / ==can't==, nunca \"cans\"",
     "Clue B: Sam ==can't== dance."
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "Sam ___ play the guitar.",
      "blocos": [
       "can't",
       "cans",
       "can"
      ],
      "resposta": [
       [
        "can"
       ]
      ],
      "feedback": {
       "cans": "CAN never takes -s."
      }
     },
     {
      "tipo": "montar",
      "frase": "Sam ___ dance.",
      "blocos": [
       "can't",
       "can",
       "don't"
      ],
      "resposta": [
       [
        "can't"
       ]
      ],
      "feedback": {
       "can": "Clue B: Sam CAN'T dance."
      }
     },
     {
      "tipo": "montar",
      "frase": "Lucy and Mia ___ sing.",
      "blocos": [
       "cans",
       "can",
       "can't"
      ],
      "resposta": [
       [
        "can"
       ]
      ],
      "feedback": {
       "can't": "Clue B: Lucy and Mia CAN sing."
      }
     }
    ],
    "solucao": "Sam **can** play the guitar. Sam **can't** dance. Lucy and Mia **can** sing.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "can / can't"
     }
    ]
   },
   {
    "titulo": "True or false?",
    "tipo": "Escape lock",
    "onomatopeia": "BOOM!",
    "passos": [
     [
      "👀",
      "Read the sentences.",
      "Leia as frases."
     ],
     [
      "👆",
      "Click TRUE or FALSE.",
      "Clique em TRUE (verdadeiro) ou FALSE (falso). Confira nas pistas."
     ]
    ],
    "dicas": [
     "Check clue B.",
     "Mia ==can't== play the guitar. Sam ==can't== dance."
    ],
    "partes": [
     {
      "tipo": "classificar",
      "categorias": [
       "TRUE",
       "FALSE"
      ],
      "itens": [
       {
        "texto": "Sam can sing.",
        "resposta": 0
       },
       {
        "texto": "Mia can play the guitar.",
        "resposta": 1
       },
       {
        "texto": "Lucy can dance.",
        "resposta": 0
       },
       {
        "texto": "Sam can dance.",
        "resposta": 1
       }
      ]
     }
    ],
    "solucao": "FALSE: \"Mia can play the guitar.\" · \"Sam can dance.\"",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "can / can't"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "I can ",
   "tarefa": "dizer o que você sabe e não sabe fazer.",
   "foco": "Actions & abilities",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: I can…",
     "Exemplo: I can play soccer. I can't play the piano."
    ]
   ]
  }
 },
 {
  "id": "b8-agora-d1",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "agora",
  "ordem": 8,
  "tema": "Actions & abilities",
  "degrau": 1,
  "mes": "2026-10",
  "numero": "#08",
  "titulo": "What Are They Doing?",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! Look at the park. What are they [[doing|fazendo]] now?"
  },
  "evidencias": [],
  "travas": [
   {
    "titulo": "Picture words",
    "tipo": "Pictures",
    "onomatopeia": "YES!",
    "passos": [
     [
      "👆",
      "Click the right word.",
      "Para cada figura, clique na palavra certa."
     ]
    ],
    "dicas": [
     "==reading== = lendo · ==eating== = comendo",
     "==painting== = pintando · ==playing== = jogando/brincando"
    ],
    "partes": [
     {
      "tipo": "escolha",
      "figura": "📖",
      "estilo": "pilulas",
      "opcoes": [
       "reading",
       "swimming"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "figura": "🍽️",
      "estilo": "pilulas",
      "opcoes": [
       "eating",
       "running"
      ],
      "resposta": 0
     },
     {
      "tipo": "escolha",
      "figura": "🎨",
      "estilo": "pilulas",
      "opcoes": [
       "sleeping",
       "painting"
      ],
      "resposta": 1
     },
     {
      "tipo": "escolha",
      "figura": "🎮",
      "estilo": "pilulas",
      "opcoes": [
       "playing",
       "cooking"
      ],
      "resposta": 0
     }
    ],
    "solucao": "📖 reading · 🍽️ eating · 🎨 painting · 🎮 playing",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "vocabulário: verbos + -ing"
     }
    ]
   },
   {
    "titulo": "Listen and click",
    "tipo": "Listening",
    "onomatopeia": "BOOM!",
    "passos": [
     [
      "🎧",
      "Listen.",
      "Ouça o áudio. Pode repetir quantas vezes quiser."
     ],
     [
      "👆",
      "Click the answer.",
      "Clique na resposta que combina com o que você ouviu."
     ]
    ],
    "dicas": [
     "==reading== = 📖 · ==eating== = 🍽️",
     "Toque em 📄 TEXT para ler o áudio."
    ],
    "partes": [
     {
      "tipo": "audio",
      "fala": "She is reading.",
      "velocidade": 0.8
     },
     {
      "tipo": "escolha",
      "estilo": "figuras",
      "opcoes": [
       {
        "emoji": "📖"
       },
       {
        "emoji": "🎨"
       }
      ],
      "resposta": 0
     },
     {
      "tipo": "audio",
      "fala": "He is eating.",
      "velocidade": 0.8
     },
     {
      "tipo": "escolha",
      "estilo": "figuras",
      "opcoes": [
       {
        "emoji": "🎮"
       },
       {
        "emoji": "🍽️"
       }
      ],
      "resposta": 1
     }
    ],
    "solucao": "\"She is reading.\" 📖 · \"He is eating.\" 🍽️",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "compreensão oral: ações"
     }
    ]
   },
   {
    "titulo": "What is she doing?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentence.",
      "Agora (now): is + verbo com -ING. Ex.: she is reading."
     ]
    ],
    "dicas": [
     "agora = ==is== + verbo + ==ing==",
     "She is ==reading==. He ==is== running."
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "She is ___.",
      "blocos": [
       "reading",
       "read"
      ],
      "resposta": [
       [
        "reading"
       ]
      ],
      "figura": "👧📖",
      "feedback": {
       "read": "Now → -ING: she is READING."
      }
     },
     {
      "tipo": "montar",
      "frase": "He ___ running.",
      "blocos": [
       "is",
       "are"
      ],
      "resposta": [
       [
        "is"
       ]
      ],
      "figura": "👦🏃",
      "feedback": {
       "are": "He = 1 person → IS."
      }
     }
    ],
    "solucao": "She is **reading**. He **is** running.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "present continuous"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "Now I am ",
   "tarefa": "dizer o que você está fazendo agora.",
   "foco": "Actions & abilities",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: Now I am…",
     "Exemplo: Now I am playing a game."
    ]
   ]
  }
 },
 {
  "id": "b8-agora-d2",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "agora",
  "ordem": 8,
  "tema": "Actions & abilities",
  "degrau": 2,
  "mes": "2026-10",
  "numero": "#08",
  "titulo": "What Are They Doing?",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! The family is in the park. What are they [[doing|fazendo]]?"
  },
  "evidencias": [
   {
    "id": "A",
    "aba": "A · Photo",
    "blocos": [
     {
      "tipo": "meta",
      "texto": "In the park, now"
     },
     {
      "tipo": "itens",
      "itens": [
       [
        "👧🎨",
        "Lucy"
       ],
       [
        "👦⚽",
        "Ben"
       ],
       [
        "👨📖",
        "Tom"
       ],
       [
        "👩🍦",
        "Rosa"
       ]
      ]
     }
    ]
   },
   {
    "id": "B",
    "aba": "B · Message",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "perfil",
      "personagem": "lucy",
      "nome": "Lucy",
      "meta": "message"
     },
     {
      "tipo": "post",
      "texto": "I'm in the park! I'm [[painting|pintando]] a [[tree|árvore]]. Ben is playing soccer."
     }
    ]
   },
   {
    "id": "C",
    "aba": "C · Audio",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "audio",
      "personagem": "rosa",
      "nome": "Rosa",
      "meta": "voice message",
      "velocidade": 0.85,
      "fala": "Hi! I'm eating ice cream. Tom is reading a book."
     }
    ]
   }
  ],
  "travas": [
   {
    "titulo": "Read and listen",
    "tipo": "Evidence",
    "onomatopeia": "YES!",
    "passos": [
     [
      "👀",
      "Read message B.",
      "Leia a mensagem (pista B)."
     ],
     [
      "🎧",
      "Listen to audio C.",
      "Ouça o áudio (pista C)."
     ],
     [
      "👆",
      "Choose the answers.",
      "Escolha as respostas."
     ]
    ],
    "dicas": [
     "Lucy says: \"I'm ==painting== a tree.\"",
     "Rosa says: \"Tom is ==reading== a book.\""
    ],
    "partes": [
     {
      "tipo": "escolha",
      "pergunta": "What is Lucy doing?",
      "opcoes": [
       "eating",
       "painting",
       "reading"
      ],
      "resposta": 1
     },
     {
      "tipo": "escolha",
      "pergunta": "What is Tom doing?",
      "opcoes": [
       "eating ice cream",
       "playing soccer",
       "reading a book"
      ],
      "resposta": 2
     }
    ],
    "solucao": "What is Lucy doing? **painting** · What is Tom doing? **reading a book**",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "localizar informação: ações"
     }
    ]
   },
   {
    "titulo": "Am, is or are?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentences.",
      "I am · he/she is · they are + verbo com -ING."
     ]
    ],
    "dicas": [
     "I ==am== · he/she ==is== · they ==are==",
     "Tom and Rosa = they → ==are=="
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "Ben ___ playing soccer.",
      "blocos": [
       "am",
       "is",
       "are"
      ],
      "resposta": [
       [
        "is"
       ]
      ],
      "figura": "⚽",
      "feedback": {
       "are": "Ben = he → IS."
      }
     },
     {
      "tipo": "montar",
      "frase": "I ___ painting.",
      "blocos": [
       "am",
       "are",
       "is"
      ],
      "resposta": [
       [
        "am"
       ]
      ],
      "figura": "🎨",
      "feedback": {
       "is": "With I → AM."
      }
     },
     {
      "tipo": "montar",
      "frase": "Tom and Rosa ___ in the park.",
      "blocos": [
       "is",
       "am",
       "are"
      ],
      "resposta": [
       [
        "are"
       ]
      ],
      "figura": "🌳",
      "feedback": {
       "is": "Tom and Rosa = they → ARE."
      }
     }
    ],
    "solucao": "Ben **is** playing soccer. I **am** painting. Tom and Rosa **are** in the park.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "present continuous (am/is/are)"
     }
    ]
   },
   {
    "titulo": "Add -ing",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete with -ING.",
      "Depois de is/am/are, o verbo ganha -ING."
     ]
    ],
    "dicas": [
     "is + verbo + ==ing==",
     "Rosa is ==eating==."
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "Rosa is ___ ice cream.",
      "blocos": [
       "eats",
       "eat",
       "eating"
      ],
      "resposta": [
       [
        "eating"
       ]
      ],
      "figura": "🍦",
      "feedback": {
       "eat": "After IS → EATING."
      }
     },
     {
      "tipo": "montar",
      "frase": "Lucy is ___ a tree.",
      "blocos": [
       "paints",
       "paint",
       "painting"
      ],
      "resposta": [
       [
        "painting"
       ]
      ],
      "figura": "🎨",
      "feedback": {
       "paint": "After IS → PAINTING."
      }
     }
    ],
    "solucao": "Rosa is **eating** ice cream. Lucy is **painting** a tree.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "present continuous (-ing)"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "Now I am ",
   "tarefa": "dizer o que você está fazendo agora.",
   "foco": "Actions & abilities",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: Now I am…",
     "Exemplo: Now I am studying English."
    ]
   ]
  }
 },
 {
  "id": "b8-agora-d3",
  "serie": "todas",
  "saga": "base",
  "trilha": "base",
  "missao": "agora",
  "ordem": 8,
  "tema": "Actions & abilities",
  "degrau": 3,
  "mes": "2026-10",
  "numero": "#08",
  "titulo": "What Are They Doing?",
  "semNota": true,
  "abertura": {
   "personagem": "max",
   "nome": "COACH MAX",
   "texto": "Hi, agent! Someone took a [[photo|foto]] in the park. Who?"
  },
  "evidencias": [
   {
    "id": "A",
    "aba": "A · Photo",
    "blocos": [
     {
      "tipo": "meta",
      "texto": "Who took this photo? The person with the camera is NOT in the photo."
     },
     {
      "tipo": "itens",
      "itens": [
       [
        "👦⚽",
        "a boy playing soccer"
       ],
       [
        "👧🎨",
        "a girl painting"
       ],
       [
        "👨📖",
        "a man reading"
       ]
      ]
     }
    ]
   },
   {
    "id": "B",
    "aba": "B · People",
    "blocos": [
     {
      "tipo": "fichas",
      "fichas": [
       {
        "personagem": "ben",
        "nome": "BEN",
        "linhas": [
         "I am playing soccer."
        ]
       },
       {
        "personagem": "rosa",
        "nome": "ROSA",
        "linhas": [
         "I am [[taking photos|tirando fotos]]."
        ]
       },
       {
        "personagem": "tom",
        "nome": "TOM",
        "linhas": [
         "I am reading."
        ]
       }
      ]
     }
    ]
   },
   {
    "id": "C",
    "aba": "C · Audio",
    "moldura": "celular",
    "blocos": [
     {
      "tipo": "audio",
      "personagem": "lucy",
      "nome": "Lucy",
      "meta": "voice message",
      "velocidade": 0.85,
      "fala": "Hi! I'm painting a tree. My mom is taking photos of us. My dad isn't playing. He is reading."
     }
    ]
   }
  ],
  "travas": [
   {
    "titulo": "Who took the photo?",
    "tipo": "Evidence",
    "onomatopeia": "GOTCHA!",
    "passos": [
     [
      "🔎",
      "Compare the clues.",
      "Compare as pistas A e B."
     ],
     [
      "👆",
      "Click the person.",
      "Clique em quem tirou a foto."
     ]
    ],
    "dicas": [
     "The person with the camera is ==not in the photo==.",
     "Rosa is ==taking photos==."
    ],
    "partes": [
     {
      "tipo": "escolha",
      "estilo": "pessoas",
      "pergunta": "",
      "opcoes": [
       {
        "personagem": "rosa",
        "texto": "ROSA"
       },
       {
        "personagem": "tom",
        "texto": "TOM"
       },
       {
        "personagem": "ben",
        "texto": "BEN"
       }
      ],
      "resposta": 0,
      "feedback": {
       "1": "Tom is in the photo: he is reading.",
       "2": "Ben is in the photo: he is playing soccer."
      }
     }
    ],
    "solucao": "It's **Rosa**: she is taking photos!",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "cruzar informações"
     }
    ]
   },
   {
    "titulo": "Lucy's message",
    "tipo": "Listening",
    "onomatopeia": "YES!",
    "passos": [
     [
      "🎧",
      "Listen to audio C.",
      "Ouça o áudio (pista C). Pode repetir ou abrir o texto."
     ],
     [
      "👆",
      "Answer the questions.",
      "Responda às perguntas."
     ]
    ],
    "dicas": [
     "Listen for ==painting== and ==reading==.",
     "Lucy says: \"My dad ==isn't playing==. He is reading.\""
    ],
    "partes": [
     {
      "tipo": "audio",
      "evidencia": "C"
     },
     {
      "tipo": "escolha",
      "pergunta": "What is Lucy painting?",
      "opcoes": [
       "a dog",
       "a house",
       "a tree"
      ],
      "resposta": 2
     },
     {
      "tipo": "escolha",
      "pergunta": "Is Tom playing?",
      "opcoes": [
       "No, he is eating.",
       "No, he isn't. He is reading.",
       "Yes, he is."
      ],
      "resposta": 1
     }
    ],
    "solucao": "What is Lucy painting? **a tree** · Is Tom playing? **No, he isn't. He is reading.**",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "compreensão oral: ações"
     }
    ]
   },
   {
    "titulo": "What are they doing?",
    "tipo": "Blocks",
    "onomatopeia": "POW!",
    "passos": [
     [
      "🧩",
      "Complete the sentences.",
      "am/is/are + verbo com -ING."
     ]
    ],
    "dicas": [
     "he/she ==is== · they ==are== · verbo + ==ing==",
     "Ben and Lucy = they → ==are=="
    ],
    "partes": [
     {
      "tipo": "montar",
      "frase": "Rosa ___ taking photos.",
      "blocos": [
       "am",
       "is",
       "are"
      ],
      "resposta": [
       [
        "is"
       ]
      ],
      "feedback": {
       "are": "Rosa = she → IS."
      }
     },
     {
      "tipo": "montar",
      "frase": "Ben and Lucy ___ playing in the park.",
      "blocos": [
       "am",
       "is",
       "are"
      ],
      "resposta": [
       [
        "are"
       ]
      ],
      "feedback": {
       "is": "Ben and Lucy = they → ARE."
      }
     },
     {
      "tipo": "montar",
      "frase": "Tom is ___ a book.",
      "blocos": [
       "reading",
       "reads",
       "read"
      ],
      "resposta": [
       [
        "reading"
       ]
      ],
      "feedback": {
       "read": "After IS → READING."
      }
     }
    ],
    "solucao": "Rosa **is** taking photos. Ben and Lucy **are** playing in the park. Tom is **reading** a book.",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "present continuous"
     }
    ]
   },
   {
    "titulo": "True or false?",
    "tipo": "Escape lock",
    "onomatopeia": "BOOM!",
    "passos": [
     [
      "👀",
      "Read the sentences.",
      "Leia as frases."
     ],
     [
      "👆",
      "Click TRUE or FALSE.",
      "Clique em TRUE (verdadeiro) ou FALSE (falso). Confira nas pistas."
     ]
    ],
    "dicas": [
     "Check all the clues.",
     "Ben is playing ==soccer==. Lucy is ==painting==."
    ],
    "partes": [
     {
      "tipo": "classificar",
      "categorias": [
       "TRUE",
       "FALSE"
      ],
      "itens": [
       {
        "texto": "Rosa is taking photos.",
        "resposta": 0
       },
       {
        "texto": "Ben is painting.",
        "resposta": 1
       },
       {
        "texto": "Tom is reading.",
        "resposta": 0
       },
       {
        "texto": "Lucy is playing soccer.",
        "resposta": 1
       }
      ]
     }
    ],
    "solucao": "FALSE: \"Ben is painting.\" · \"Lucy is playing soccer.\"",
    "etiquetas": [
     {
      "codigo": "BASE",
      "foco": "present continuous"
     }
    ]
   }
  ],
  "final": {
   "titulo": "Your turn!",
   "personagem": "max",
   "inicio": "Now I am ",
   "tarefa": "dizer o que você e outra pessoa estão fazendo agora.",
   "foco": "Actions & abilities",
   "passos": [
    [
     "✍️",
     "Write a sentence.",
     "Escreva uma frase em inglês sobre você. Não vale pontos, só recebe comentário."
    ],
    [
     "💡",
     "Start: Now I am…",
     "Exemplo: Now I am reading. My friend is playing."
    ]
   ]
  }
 }
];

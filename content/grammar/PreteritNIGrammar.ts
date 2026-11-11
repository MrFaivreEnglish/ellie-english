const PreteritNIGrammar = {
  id: '36',
  title: 'Prétérit Négatif et Interrogatif',
  description: 'Learn negative and interrogative forms in past simple',
  imageUrl: 'https://wretggbpaejzjdilemit.supabase.co/storage/v1/object/public/lesson-images/15274719ab/preterit-negatif-et-interrogatif.webp',
  textContent: {
    cards: [
      {
        eyebrow: 'Le négatif',
        paragraph: 'Ici, pas de verbes réguliers ou irréguliers.',
        tip: "Formule : sujet + didn't + base verbale, à toutes les personnes, sauf avec be.",
        columns: [
          {
            label: "Sujet + DIDN'T + base verbale",
            accent: 'coral',
            rows: ["I **didn't** go", "You **didn't** go", "He / She / It **didn't** go", "We **didn't** go", "They **didn't** go"],
          },
        ],
        subsections: [
          {
            text: 'Avec **be** :',
            accent: 'amber',
            rows: ["I **wasn't**", "You **weren't**", "He / She / It **wasn't**", "We **weren't**", "They **weren't**"],
          },
        ],
      },
      {
        eyebrow: "L'interrogatif",
        paragraph: 'À toutes les personnes, sauf avec be.',
        tip: 'Formule : did + sujet + base verbale ?',
        columns: [
          {
            label: 'DID + sujet + base verbale ?',
            accent: 'blue',
            rows: ['**Did** I go?', '**Did** you go?', '**Did** he / she / it go?', '**Did** we go?', '**Did** they go?'],
          },
        ],
        subsections: [
          {
            text: 'Avec **be** :',
            accent: 'teal',
            rows: ['**Was** I', '**Were** you', '**Was** he / she / it', '**Were** we', '**Were** they'],
          },
        ],
      },
    ],
  },
translateExercises: [
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Elle n'est pas allée au parc.",
    answer: "She didn't go to the park.",
    wordBank: ["She", "didn't", "go", "to", "the", "park.", "Did"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "A-t-elle mangé la pizza ?",
    answer: "Did she eat the pizza?",
    wordBank: ["Did", "she", "eat", "the", "pizza?", "didn't"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Il n'a pas vu le film.",
    answer: "He didn't see the movie.",
    wordBank: ["He", "didn't", "see", "the", "movie.", "Did"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "As-tu étudié hier ?",
    answer: "Did you study yesterday?",
    wordBank: ["Did", "you", "study", "yesterday?", "didn't"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Elle n'a pas fini son livre.",
    answer: "She didn't finish her book.",
    wordBank: ["She", "didn't", "finish", "her", "book.", "Did"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "A-t-il appelé sa mère ?",
    answer: "Did he call his mother?",
    wordBank: ["Did", "he", "call", "his", "mother?", "didn't"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Nous n'avons pas visité le musée.",
    answer: "We didn't visit the museum.",
    wordBank: ["We", "didn't", "visit", "the", "museum.", "Did"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Sont-ils arrivés tôt ?",
    answer: "Did they arrive early?",
    wordBank: ["Did", "they", "arrive", "early?", "didn't"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Mon équipe n'a pas gagné.",
    answer: "My team didn't win.",
    wordBank: ["My", "team", "didn't", "win.", "Did"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "A-t-elle écrit une lettre ?",
    answer: "Did she write a letter?",
    wordBank: ["Did", "she", "write", "a", "letter?", "didn't"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Il n'a pas appelé hier.",
    answer: "He didn't call yesterday.",
    wordBank: ["He", "didn't", "call", "yesterday.", "Did"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ont-ils fini le jeu ?",
    answer: "Did they finish the game?",
    wordBank: ["Did", "they", "finish", "the", "game?", "didn't"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Elle n'a pas conduit la voiture.",
    answer: "She didn't drive the car.",
    wordBank: ["She", "didn't", "drive", "the", "car.", "Did"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "As-tu vu mon sac ?",
    answer: "Did you see my bag?",
    wordBank: ["Did", "you", "see", "my", "bag?", "didn't"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ils n'ont pas acheté de billets.",
    answer: "They didn't buy tickets.",
    wordBank: ["They", "didn't", "buy", "tickets.", "Did"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Nous sommes-nous rencontrés avant ?",
    answer: "Did we meet before?",
    wordBank: ["Did", "we", "meet", "before?", "didn't"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Il n'est pas parti tôt.",
    answer: "He didn't leave early.",
    wordBank: ["He", "didn't", "leave", "early.", "Did"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "A-t-elle ouvert la porte ?",
    answer: "Did she open the door?",
    wordBank: ["Did", "she", "open", "the", "door?", "didn't"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Le chien n'a pas mangé.",
    answer: "The dog didn't eat.",
    wordBank: ["The", "dog", "didn't", "eat.", "Did"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "A-t-il aidé son frère ?",
    answer: "Did he help his brother?",
    wordBank: ["Did", "he", "help", "his", "brother?", "didn't"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Tu n'as pas fermé la fenêtre.",
    answer: "You didn't close the window.",
    wordBank: ["You", "didn't", "close", "the", "window.", "Did"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Avez-vous joué dehors ?",
    answer: "Did you play outside?",
    wordBank: ["Did", "you", "play", "outside?", "didn't"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ils n'ont pas écouté la chanson.",
    answer: "They didn't listen to the song.",
    wordBank: ["They", "didn't", "listen", "to", "the", "song.", "Did"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "A-t-elle trouvé ses clés ?",
    answer: "Did she find her keys?",
    wordBank: ["Did", "she", "find", "her", "keys?", "didn't"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Nous n'avons pas regardé la télé.",
    answer: "We didn't watch TV.",
    wordBank: ["We", "didn't", "watch", "TV.", "Did"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ont-ils ouvert le magasin ?",
    answer: "Did they open the shop?",
    wordBank: ["Did", "they", "open", "the", "shop?", "didn't"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Elle n'a pas lu le message.",
    answer: "She didn't read the message.",
    wordBank: ["She", "didn't", "read", "the", "message.", "Did"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "As-tu bu de l'eau ?",
    answer: "Did you drink water?",
    wordBank: ["Did", "you", "drink", "water?", "didn't"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Le bus n'est pas venu.",
    answer: "The bus didn't come.",
    wordBank: ["The", "bus", "didn't", "come.", "Did"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "A-t-il cassé son téléphone ?",
    answer: "Did he break his phone?",
    wordBank: ["Did", "he", "break", "his", "phone?", "didn't"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Je n'ai pas compris la question.",
    answer: "I didn't understand the question.",
    wordBank: ["I", "didn't", "understand", "the", "question.", "Did"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "A-t-elle chanté hier ?",
    answer: "Did she sing yesterday?",
    wordBank: ["Did", "she", "sing", "yesterday?", "didn't"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ils n'ont pas parlé anglais.",
    answer: "They didn't speak English.",
    wordBank: ["They", "didn't", "speak", "English.", "Did"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "As-tu pris le bus ?",
    answer: "Did you take the bus?",
    wordBank: ["Did", "you", "take", "the", "bus?", "didn't"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Elle n'a pas dormi.",
    answer: "She didn't sleep.",
    wordBank: ["She", "didn't", "sleep.", "Did"]
  }
],
  exercises: [
    { "question": "He ___ (not go) to the party last night.", "answer": "didn't go", "options": ["didn't go","not went","doesn't go","didn't gone"] },
    { "question": "___ she ___ (eat) breakfast yesterday?", "answer": "Did she eat", "options": ["Did she eat","Did she eaten","Has she eaten","Does she eat"] },
    { "question": "They ___ (not see) the movie yesterday.", "answer": "didn't see", "options": ["didn't see","not saw","didn't saw","don't see"] },
    { "question": "___ you ___ (study) for the exam last week?", "answer": "Did you study", "options": ["Did you study","Have you studied","Do you study","Did you studied"] },
    { "question": "I ___ (not finish) my homework last night.", "answer": "didn't finish", "options": ["didn't finish","not finished","don't finish","didn't finished"] },
    { "question": "___ he ___ (call) you yesterday?", "answer": "Did he call", "options": ["Did he call","Has he called","Does he call","Did he called"] },
    { "question": "She ___ (not visit) London last summer.", "answer": "didn't visit", "options": ["didn't visit","not visited","doesn't visit","didn't visited"] },
    { "question": "___ they ___ (arrive) on time last night?", "answer": "Did they arrive", "options": ["Did they arrive","Have they arrived","Do they arrive","Did they arrived"] },
    { "question": "We ___ (not win) the game on Saturday.", "answer": "didn't win", "options": ["didn't win","not won","doesn't win","didn't won"] },
    { "question": "___ she ___ (write) the letter yesterday?", "answer": "Did she write", "options": ["Did she write","Has she written","Does she write","Did she written"] },
    { "question": "You ___ (not call) me yesterday.", "answer": "didn't call", "options": ["didn't call","not called","don't call","didn't called"] },
    { "question": "___ they ___ (finish) work early on Friday?", "answer": "Did they finish", "options": ["Did they finish","Have they finished","Do they finish","Did they finished"] },
    { question: "He ___ (not drive) yesterday.", answer: "didn't drive", options: ["didn't drive", "not drove", "doesn't drive", "didn't driven"] },
    { "question": "___ you ___ (see) that film last weekend?", "answer": "Did you see", "options": ["Did you see","Have you seen","Do you see","Did you saw"] },
    { "question": "She ___ (not buy) a new car last year.", "answer": "didn't buy", "options": ["didn't buy","not bought","doesn't buy","didn't bought"] },
    { "question": "___ we ___ (meet) at the party last year?", "answer": "Did we meet", "options": ["Did we meet","Have we met","Do we meet","Did we met"] },
    { "question": "They ___ (not leave) early yesterday.", "answer": "didn't leave", "options": ["didn't leave","not left","don't leave","didn't left"] },
    { "question": "___ she ___ (open) the door yesterday morning?", "answer": "Did she open", "options": ["Did she open","Has she opened","Does she open","Did she opened"] },
    { "question": "I ___ (not eat) lunch yesterday.", "answer": "didn't eat", "options": ["didn't eat","not eaten","don't eat","didn't eaten"] },
    { "question": "___ he ___ (help) you yesterday?", "answer": "Did he help", "options": ["Did he help","Has he helped","Does he help","Did he helped"] },
    { "question": "We ___ (not watch) TV last night.", "answer": "didn't watch", "options": ["didn't watch","not watched","don't watch","didn't watched"] },
    { "question": "___ you ___ (buy) a gift last week?", "answer": "Did you buy", "options": ["Did you buy","Have you bought","Do you buy","Did you bought"] },
    { "question": "He ___ (not finish) the race last Sunday.", "answer": "didn't finish", "options": ["didn't finish","not finished","don't finish","didn't finished"] },
    { "question": "___ they ___ (start) the test at 9 o'clock yesterday?", "answer": "Did they start", "options": ["Did they start","Have they started","Do they start","Did they started"] },
    { "question": "She ___ (not sing) at the concert last week.", "answer": "didn't sing", "options": ["didn't sing","not sung","doesn't sing","didn't sung"] }
  ]
};

export default PreteritNIGrammar;

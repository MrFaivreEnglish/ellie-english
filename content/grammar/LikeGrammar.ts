const LikeGrammar = {
  id: '17',
  title: 'Like',
  description: 'Learn how to express likes and preferences',
  category: 'Verbs',
  imageUrl: 'https://wretggbpaejzjdilemit.supabase.co/storage/v1/object/public/lesson-images/15274719ab/like.webp?v=dec2d22953',
  textContent: {
    cards: [
      {
        eyebrow: 'Quand on aime un objet, une personne',
        tip: 'Formule : sujet + verbe de goût + groupe nominal.',
        columns: [
          {
            label: 'Sujet',
            accent: 'blue',
            rows: ['I', 'You', 'He / She / It', 'We', 'They'],
          },
          {
            label: 'Verbe de goût',
            accent: 'coral',
            rows: ["Like(s)", "Hate(s)", "Do(es)n't like"],
          },
          {
            label: 'Groupe nominal',
            accent: 'teal',
            rows: ['Books.', 'Pizza.', 'Football.', 'Etc.'],
          },
        ],
        examples: [
          { en: 'I **like** books.', fr: "J'aime les livres." },
          { en: "He **doesn't like** fish.", fr: "Il n'aime pas les poissons." },
        ],
      },
      {
        eyebrow: 'Quand on aime faire quelque chose',
        tip: 'Formule : sujet + verbe de goût + verbe +ING.',
        columns: [
          {
            label: 'Sujet',
            accent: 'blue',
            rows: ['I', 'You', 'He / She / It', 'We', 'They'],
          },
          {
            label: 'Verbe de goût',
            accent: 'coral',
            rows: ["Like(s)", "Hate(s)", "Do(es)n't like"],
          },
          {
            label: 'Verbe +ING',
            accent: 'teal',
            rows: ['Dancing.', 'Singing.', 'Playing.', 'Etc.'],
          },
        ],
        examples: [
          { en: 'I **like reading** books.', fr: "J'aime lire des livres." },
          { en: "He **doesn't like eating** fish.", fr: "Il n'aime pas manger de poisson." },
        ],
      },
      {
        eyebrow: 'Nom ou verbe ? Regarde la phrase en français',
        paragraph: "Après « aimer », s'il y a un nom (le foot, la pizza), on écrit like + le nom. S'il y a un verbe (jouer, manger), on écrit like + le verbe en -ING.",
        examples: [
          { en: 'I **like** football.', fr: "J'aime le foot. → un nom" },
          { en: 'I **like playing** football.', fr: "J'aime jouer au foot. → un verbe" },
          { en: 'She **likes** pizza.', fr: 'Elle aime la pizza. → un nom' },
          { en: 'She **likes eating** pizza.', fr: 'Elle aime manger de la pizza. → un verbe' },
        ],
      },
    ],
  },
translateExercises: [
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "J'aime les jeux.",
    answer: "I like games.",
    wordBank: ["I", "like", "games.", "likes", "play", "playing"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Elle aime la glace.",
    answer: "She likes ice cream.",
    wordBank: ["She", "likes", "ice", "cream.", "like", "eat", "eating"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "J'aime regarder la télé.",
    answer: "I like watching TV.",
    wordBank: ["I", "like", "watching", "TV.", "likes", "watch", "watches"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Elle aime les livres.",
    answer: "She likes books.",
    wordBank: ["She", "likes", "books.", "like", "read", "reading"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Nous aimons aller au parc.",
    answer: "We like going to the park.",
    wordBank: ["We", "like", "going", "to", "the", "park.", "likes", "go", "goes"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Tu aimes les jeux vidéo.",
    answer: "You like video games.",
    wordBank: ["You", "like", "video", "games.", "likes", "play", "playing"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Il aime dormir.",
    answer: "He likes sleeping.",
    wordBank: ["He", "likes", "sleeping.", "like", "sleep", "sleeps"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Mes amis aiment voyager.",
    answer: "My friends like traveling.",
    wordBank: ["My friends", "like", "traveling.", "likes", "travel", "travels"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "J'aime apprendre.",
    answer: "I like learning.",
    wordBank: ["I", "like", "learning.", "likes", "learn", "learns"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ils aiment la pizza.",
    answer: "They like pizza.",
    wordBank: ["They", "like", "pizza.", "likes", "eat", "eating"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Elle aime peindre.",
    answer: "She likes painting.",
    wordBank: ["She", "likes", "painting.", "like", "paint", "paints"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Il aime le football.",
    answer: "He likes football.",
    wordBank: ["He", "likes", "football.", "like", "play", "playing"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Nous aimons nager.",
    answer: "We like swimming.",
    wordBank: ["We", "like", "swimming.", "likes", "swim", "swims"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Elle aime chanter.",
    answer: "She likes singing.",
    wordBank: ["She", "likes", "singing.", "like", "sing", "sings"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Nous aimons la glace.",
    answer: "We like ice cream.",
    wordBank: ["We", "like", "ice", "cream.", "likes", "eat", "eating"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Le chien aime courir.",
    answer: "The dog likes running.",
    wordBank: ["The", "dog", "likes", "running.", "like", "run", "runs"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "J'aime la cuisine française.",
    answer: "I like French food.",
    wordBank: ["I", "like", "French", "food.", "likes", "eat", "eating"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Il aime le basket.",
    answer: "He likes basketball.",
    wordBank: ["He", "likes", "basketball.", "like", "play", "playing"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "J'aime le gâteau.",
    answer: "I like cake.",
    wordBank: ["I", "like", "cake.", "likes", "bake", "baking"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ils aiment travailler.",
    answer: "They like working.",
    wordBank: ["They", "like", "working.", "likes", "work", "works"]
  }
],

  exercises: [
  {"question":"I ___ tennis every weekend. (J'aime jouer au tennis tous les week-ends.)","answer":"like playing","options":["like playing","likes playing","like play","like"]},
  {"question":"She ___ chocolate ice cream. (Elle aime la glace au chocolat.)","answer":"likes","options":["likes","like","likes eating","like eating"]},
  {"question":"They ___ movies on Fridays. (Ils aiment regarder des films le vendredi.)","answer":"like watching","options":["like watching","likes watching","like watch","like"]},
  {"question":"He ___ books before bed. (Il aime lire des livres avant de dormir.)","answer":"likes reading","options":["likes reading","like reading","likes read","likes"]},
  {"question":"We ___ to the beach in summer. (Nous aimons aller à la plage l'été.)","answer":"like going","options":["like going","likes going","like go","like"]},
  {"question":"You ___ video games. (Tu aimes les jeux vidéo.)","answer":"like","options":["like","likes","like playing","likes playing"]},
  {"question":"The cat ___ on the sofa. (Le chat aime dormir sur le canapé.)","answer":"likes sleeping","options":["likes sleeping","like sleeping","likes sleep","likes"]},
  {"question":"My friends ___ by train. (Mes amis aiment voyager en train.)","answer":"like traveling","options":["like traveling","likes traveling","like travel","like"]},
  {"question":"The teacher ___ stories to the class. (Le professeur aime lire des histoires à la classe.)","answer":"likes reading","options":["likes reading","like reading","likes read","likes"]},
  {"question":"I ___ new things. (J'aime apprendre de nouvelles choses.)","answer":"like learning","options":["like learning","likes learning","like learn","like"]},
  {"question":"They ___ pizza. (Ils aiment la pizza.)","answer":"like","options":["like","likes","like eating","likes eating"]},
  {"question":"She ___ pictures. (Elle aime peindre des tableaux.)","answer":"likes painting","options":["likes painting","like painting","likes paint","likes"]},
  {"question":"The children ___ outside. (Les enfants aiment jouer dehors.)","answer":"like playing","options":["like playing","likes playing","like play","like"]},
  {"question":"He ___ football. (Il aime le football.)","answer":"likes","options":["likes","like","likes playing","like playing"]},
  {"question":"I ___ in the pool. (J'aime nager à la piscine.)","answer":"like swimming","options":["like swimming","likes swimming","like swim","like"]},
  {"question":"She ___ in the choir. (Elle aime chanter dans la chorale.)","answer":"likes singing","options":["likes singing","like singing","likes sing","likes"]},
  {"question":"We ___ ice cream on hot days. (Nous aimons la glace quand il fait chaud.)","answer":"like","options":["like","likes","like eating","likes eating"]},
  {"question":"The dog ___ the ball. (Le chien aime courir après la balle.)","answer":"likes chasing","options":["likes chasing","like chasing","likes chase","likes"]},
  {"question":"My brother ___ comics. (Mon frère aime les BD.)","answer":"likes","options":["likes","like","likes reading","like reading"]},
  {"question":"I ___ Italian food. (J'aime cuisiner des plats italiens.)","answer":"like cooking","options":["like cooking","likes cooking","like cook","like"]},
  {"question":"They ___ TV. (Ils aiment regarder la télé.)","answer":"like watching","options":["like watching","likes watching","like watch","like"]},
  {"question":"He ___ basketball. (Il aime le basket.)","answer":"likes","options":["likes","like","likes playing","like playing"]},
  {"question":"She ___ magazines. (Elle aime lire des magazines.)","answer":"likes reading","options":["likes reading","like reading","likes read","likes"]},
  {"question":"I ___ chocolate cake. (J'aime le gâteau au chocolat.)","answer":"like","options":["like","likes","like eating","likes eating"]},
  {"question":"The students ___ in pairs. (Les élèves aiment travailler en binôme.)","answer":"like working","options":["like working","likes working","like work","like"]},
  {"question":"My sister ___ every weekend. (Ma sœur aime danser tous les week-ends.)","answer":"likes dancing","options":["likes dancing","like dancing","likes dance","likes"]},
  {"question":"We ___ board games. (Nous aimons les jeux de société.)","answer":"like","options":["like","likes","like playing","likes playing"]},
  {"question":"He ___ ice hockey. (Il aime le hockey sur glace.)","answer":"likes","options":["likes","like","likes playing","like playing"]},
  {"question":"I ___ to music in the morning. (J'aime écouter de la musique le matin.)","answer":"like listening","options":["like listening","likes listening","like listen","like"]},
  {"question":"They ___ concerts. (Ils aiment les concerts.)","answer":"like","options":["like","likes","like going to","likes going to"]}
]

};

export default LikeGrammar;

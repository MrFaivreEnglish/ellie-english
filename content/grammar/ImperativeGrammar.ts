const ImperativeGrammar = {
  id: '25',
  title: 'Impératif',
  description: 'Learn how to use the imperative mood',
  imageUrl: 'https://wretggbpaejzjdilemit.supabase.co/storage/v1/object/public/lesson-images/15274719ab/imperatif.webp',
  textContent: {
    cards: [
      {
        eyebrow: 'Donner des ordres, des conseils',
        paragraph: "Pour donner un ordre ou un conseil, j'utilise la base verbale seule, sans sujet.",
        tip: 'Formule : base verbale + ... (et c’est tout !)',
        examples: [
          { en: '**Be** quiet!', fr: 'Taisez-vous !' },
          { en: '**Eat** your veggies!', fr: 'Mange tes légumes !' },
        ],
      },
      {
        eyebrow: "L'impératif négatif",
        paragraph: "Pour dire de ne pas faire quelque chose : don't + base verbale, sans sujet.",
        tip: "Formule : don't + base verbale.",
        examples: [
          { en: "**Don't go**!", fr: 'Ne pars pas !' },
          { en: "**Don't listen** to him!", fr: 'Ne l’écoutez pas !' },
        ],
      },
      {
        eyebrow: 'Impératif ou should ?',
        columns: [
          {
            label: 'Impératif',
            accent: 'blue',
            rows: ['Tell her.', "Don't tell her."],
          },
          {
            label: 'Should',
            accent: 'teal',
            rows: ['You should tell her.', "You shouldn't tell her."],
          },
        ],
      },
    ],
  },
translateExercises: [
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Fais tes devoirs !",
    answer: "Do your homework!",
    wordBank: ["Do", "your homework!"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Va au magasin !",
    answer: "Go to the store!",
    wordBank: ["Go", "to", "the store!"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Donne-moi le livre !",
    answer: "Give me the book!",
    wordBank: ["Give", "me", "the book!"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Sois calme !",
    answer: "Be quiet!",
    wordBank: ["Be", "quiet!"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ouvre la fenêtre !",
    answer: "Open the window!",
    wordBank: ["Open", "the window!"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ferme la porte !",
    answer: "Close the door!",
    wordBank: ["Close", "the door!"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Regarde ce film !",
    answer: "Watch that movie!",
    wordBank: ["Watch", "that movie!"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Dessine un dragon !",
    answer: "Draw a dragon!",
    wordBank: ["Draw", "a dragon!"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Appelle-moi plus tard !",
    answer: "Call me later!",
    wordBank: ["Call", "me", "later!"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Range ta chambre !",
    answer: "Clean your room!",
    wordBank: ["Clean", "your room!"]
  },

  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ne mange pas ma pizza !",
    answer: "Don't eat my pizza!",
    wordBank: ["Don't", "eat", "my pizza!"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "N’ouvre pas cette boîte !",
    answer: "Don't open that box!",
    wordBank: ["Don't", "open", "that box!"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ne touche pas au chien !",
    answer: "Don't touch the dog!",
    wordBank: ["Don't", "touch", "the dog!"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ne sois pas en retard !",
    answer: "Don't be late!",
    wordBank: ["Don't", "be", "late!"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ne ferme pas la fenêtre !",
    answer: "Don't close the window!",
    wordBank: ["Don't", "close", "the window!"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ne cours pas ici !",
    answer: "Don't run here!",
    wordBank: ["Don't", "run", "here!"]
  },

  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "S’il te plaît, aide-moi !",
    answer: "Please help me!",
    wordBank: ["Please", "help", "me!"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "S’il te plaît, assieds-toi !",
    answer: "Please sit down!",
    wordBank: ["Please", "sit down!"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "S’il te plaît, attends ici !",
    answer: "Please wait here!",
    wordBank: ["Please", "wait", "here!"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "S’il te plaît, ouvre le sac !",
    answer: "Please open the bag!",
    wordBank: ["Please", "open", "the bag!"]
  }
],

  exercises: [
    { "question": "___ your homework! (Fais tes devoirs !)", "answer": "Do your homework!", "options": ["Do your homework!","Don't do your homework!"] },
    { "question": "___ to the store! (Ne va pas au magasin !)", "answer": "Don't go to the store!", "options": ["Go to the store!","Don't go to the store!"] },
    { "question": "___ me the book! (Donne-moi le livre !)", "answer": "Give me the book!", "options": ["Give me the book!","Don't give me the book!"] },
    { "question": "___ quiet! (Sois calme !)", "answer": "Be quiet!", "options": ["Be quiet!","Don't be quiet!"] },
    { "question": "___ the window! (N'ouvre pas la fenêtre !)", "answer": "Don't open the window!", "options": ["Open the window!","Don't open the window!"] },
    { "question": "___ the door! (Ferme la porte !)", "answer": "Close the door!", "options": ["Close the door!","Don't close the door!"] },
    { "question": "___ that movie! (Ne regarde pas ce film !)", "answer": "Don't watch that movie!", "options": ["Watch that movie!","Don't watch that movie!"] },
    { "question": "___ a picture! (Dessine une image !)", "answer": "Draw a picture!", "options": ["Draw a picture!","Don't draw a picture!"] },
    { "question": "___ me later! (Appelle-moi plus tard !)", "answer": "Call me later!", "options": ["Call me later!","Don't call me later!"] },
    { "question": "___ your room! (Range ta chambre !)", "answer": "Clean your room!", "options": ["Clean your room!","Don't clean your room!"] },
    { "question": "___ the truth! (Dis la vérité !)", "answer": "Tell the truth!", "options": ["Tell the truth!","Don't tell the truth!"] },
    { "question": "___ here! (N'attends pas ici !)", "answer": "Don't wait here!", "options": ["Wait here!","Don't wait here!"] },
    { "question": "___ your hands! (Lave-toi les mains !)", "answer": "Wash your hands!", "options": ["Wash your hands!","Don't wash your hands!"] },
    { "question": "___ it now! (Ne le fais pas maintenant !)", "answer": "Don't do it now!", "options": ["Do it now!","Don't do it now!"] },
    { "question": "___ the light! (N'éteins pas la lumière !)", "answer": "Don't turn off the light!", "options": ["Turn off the light!","Don't turn off the light!"] },
    { "question": "___ us! (Rejoins-nous !)", "answer": "Join us!", "options": ["Join us!","Don't join us!"] },
    { "question": "___ your coat! (Mets ton manteau !)", "answer": "Put on your coat!", "options": ["Put on your coat!","Don't put on your coat!"] },
    { "question": "___ the email! (N'envoie pas l'e-mail !)", "answer": "Don't send the email!", "options": ["Send the email!","Don't send the email!"] },
    { "question": "___ your seat! (Prends ta place !)", "answer": "Take your seat!", "options": ["Take your seat!","Don't take your seat!"] },
    { "question": "___ the cake! (Ne mange pas le gâteau !)", "answer": "Don't eat the cake!", "options": ["Eat the cake!","Don't eat the cake!"] },
    { "question": "___ the song! (Chante la chanson !)", "answer": "Sing the song!", "options": ["Sing the song!","Don't sing the song!"] },
    { "question": "___ the question! (Réponds à la question !)", "answer": "Answer the question!", "options": ["Answer the question!","Don't answer the question!"] },
    { "question": "___ the bus! (Prends le bus !)", "answer": "Catch the bus!", "options": ["Catch the bus!","Don't catch the bus!"] },
    { "question": "___ a break! (Fais une pause !)", "answer": "Take a break!", "options": ["Take a break!","Don't take a break!"] },
    { "question": "___ careful! (Sois prudent !)", "answer": "Be careful!", "options": ["Be careful!","Don't be careful!"] }
  ]
};

export default ImperativeGrammar;

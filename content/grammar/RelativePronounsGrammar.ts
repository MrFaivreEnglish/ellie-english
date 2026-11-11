const RelativePronounsGrammar = {
  id: '39',
  title: 'Les pronoms relatifs',
  description: 'Use relative pronouns (who, which, that, whose, where) to connect clauses',
  imageUrl: 'https://wretggbpaejzjdilemit.supabase.co/storage/v1/object/public/lesson-images/15274719ab/les-pronoms-relatifs.webp',
  textContent: {
    cards: [
      {
        eyebrow: 'Pour les personnes et les objets',
        paragraph: "Je relie deux phrases. Je parle d'un nom (l'antécédent) pour ajouter une information sur lui. Le choix du pronom relatif dépend du rôle de l'antécédent dans la phrase.",
        columns: [
          { label: 'WHO · Personne', accent: 'blue', rows: ['**Who**'] },
          { label: 'WHICH · Objet, animal', accent: 'coral', rows: ['**Which**'] },
          { label: 'THAT · Personnes et objets', accent: 'teal', rows: ['**That**'] },
        ],
        examples: [
          { en: 'The girl **who** sings is my friend.', fr: 'La fille qui chante est mon amie.' },
          { en: 'The phone **which** I lost is new.', fr: "Le téléphone que j'ai perdu est neuf." },
          { en: 'I have a cat **that** can talk.', fr: 'J\'ai un chat qui sait parler.' },
        ],
      },
      {
        eyebrow: 'Pour le possesseur, le lieu et la date',
        columns: [
          { label: 'WHOSE · Possesseur', accent: 'amber', rows: ['**Whose**'] },
          { label: 'WHERE · Lieu', accent: 'coral', rows: ['**Where**'] },
          { label: 'WHEN · Date', accent: 'teal', rows: ['**When**'] },
        ],
        examples: [
          { en: 'The boy **whose** dog is cute.', fr: 'Le garçon dont le chien est mignon.' },
          { en: 'This is the café **where** we met.', fr: "C'est le café où on s'est rencontrés." },
          { en: 'The day **when** it rained.', fr: 'Le jour où il a plu.' },
        ],
      },
    ],
  },
translateExercises: [
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "L'homme qui t'a appelé attend.",
    answer: "The man who called you is waiting.",
    wordBank: ["The", "man", "who", "called", "you", "is", "waiting.", "which"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Je lis le livre que tu as recommandé.",
    answer: "I am reading the book that you recommended.",
    wordBank: ["I", "am", "reading", "the", "book", "that", "you", "recommended.", "who"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "C'est le garçon qui chante.",
    answer: "This is the boy who sings.",
    wordBank: ["This", "is", "the", "boy", "who", "sings.", "where"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "La maison que nous avons achetée est vieille.",
    answer: "The house that we bought is old.",
    wordBank: ["The", "house", "that", "we", "bought", "is", "old.", "who"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Elle est l'élève dont le frère est médecin.",
    answer: "She is the student whose brother is a doctor.",
    wordBank: ["She", "is", "the", "student", "whose", "brother", "is", "a", "doctor.", "where"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Voici le chat qui dort.",
    answer: "Here is the cat that is sleeping.",
    wordBank: ["Here", "is", "the", "cat", "that", "is", "sleeping.", "who"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Le café où nous nous sommes rencontrés était charmant.",
    answer: "The café where we met was lovely.",
    wordBank: ["The", "café", "where", "we", "met", "was", "lovely.", "who"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Le film qui a gagné le prix était brillant.",
    answer: "The movie that won the prize was brilliant.",
    wordBank: ["The", "movie", "that", "won", "the", "prize", "was", "brilliant.", "who"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Je vois la fille qui danse.",
    answer: "I see the girl who is dancing.",
    wordBank: ["I", "see", "the", "girl", "who", "is", "dancing.", "where"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Le professeur qui enseigne les maths est gentil.",
    answer: "The teacher who teaches math is kind.",
    wordBank: ["The", "teacher", "who", "teaches", "math", "is", "kind.", "where"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Je connais un endroit qui vend du bon café.",
    answer: "I know a place that sells good coffee.",
    wordBank: ["I", "know", "a", "place", "that", "sells", "good", "coffee.", "whose"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "C'est la maison où j'habite.",
    answer: "This is the house where I live.",
    wordBank: ["This", "is", "the", "house", "where", "I", "live.", "who"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Il a acheté une voiture qui est rouge.",
    answer: "He bought a car that is red.",
    wordBank: ["He", "bought", "a", "car", "that", "is", "red.", "who"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Elle vit dans une ville qui a une rivière.",
    answer: "She lives in a town that has a river.",
    wordBank: ["She", "lives", "in", "a", "town", "that", "has", "a", "river.", "who"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "J'aime le chien qui court.",
    answer: "I like the dog that is running.",
    wordBank: ["I", "like", "the", "dog", "that", "is", "running.", "where"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "La femme à qui j'ai parlé était gentille.",
    answer: "The woman who I spoke to was kind.",
    wordBank: ["The", "woman", "who", "I", "spoke", "to", "was", "kind.", "where"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "C'est le parc où nous jouions.",
    answer: "This is the park where we played.",
    wordBank: ["This", "is", "the", "park", "where", "we", "played.", "who"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Il a réparé la montre qui était cassée.",
    answer: "He fixed the watch that was broken.",
    wordBank: ["He", "fixed", "the", "watch", "that", "was", "broken.", "who"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "C'est l'ami qui aide.",
    answer: "This is the friend who helps.",
    wordBank: ["This", "is", "the", "friend", "who", "helps.", "where"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Les élèves qui étudient réussissent.",
    answer: "Students who study succeed.",
    wordBank: ["Students", "who", "study", "succeed.", "where"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "L'artiste dont les tableaux sont célèbres vit ici.",
    answer: "The artist whose paintings are famous lives here.",
    wordBank: ["The", "artist", "whose", "paintings", "are", "famous", "lives", "here.", "who"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Elle m'a donné les clés que j'avais perdues.",
    answer: "She gave me the keys that I had lost.",
    wordBank: ["She", "gave", "me", "the", "keys", "that", "I", "had", "lost.", "who"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Voici le livre que je veux.",
    answer: "Here is the book that I want.",
    wordBank: ["Here", "is", "the", "book", "that", "I", "want.", "who"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Le restaurant où nous sommes allés a fermé tôt.",
    answer: "The restaurant where we went closed early.",
    wordBank: ["The", "restaurant", "where", "we", "went", "closed", "early.", "who"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "J'ai rencontré une fille qui parle cinq langues.",
    answer: "I met a girl who speaks five languages.",
    wordBank: ["I", "met", "a", "girl", "who", "speaks", "five", "languages.", "where"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "C'est l'école où j'étudie.",
    answer: "This is the school where I study.",
    wordBank: ["This", "is", "the", "school", "where", "I", "study.", "who"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Le livre qu'elle a recommandé est épuisé.",
    answer: "The book that she recommended is sold out.",
    wordBank: ["The", "book", "that", "she", "recommended", "is", "sold", "out.", "who"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Te souviens-tu du jour où nous nous sommes rencontrés ?",
    answer: "Do you remember the day when we met?",
    wordBank: ["Do", "you", "remember", "the", "day", "when", "we", "met?", "who"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Je connais le garçon dont le chat est noir.",
    answer: "I know the boy whose cat is black.",
    wordBank: ["I", "know", "the", "boy", "whose", "cat", "is", "black.", "where"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "C'est le stylo que j'utilise.",
    answer: "This is the pen that I use.",
    wordBank: ["This", "is", "the", "pen", "that", "I", "use.", "who"]
  }
],

  exercises: [
    { "question": "The man ___ called you is waiting.", "answer": "who", "options": ["which","who","whose"] },
    { "question": "I read the book ___ you recommended.", "answer": "that", "options": ["who","where","that"] },
    { "question": "The house ___ we bought is old.", "answer": "that", "options": ["who","where","that"] },
    { question: 'She is the student ___ brother is a doctor.', answer: 'whose', options: ['whose', 'who', 'which'] },
    { question: 'The cafe ___ we met yesterday was lovely.', answer: 'where', options: ['which', 'where', 'who'] },
    { "question": "The movie ___ won the award was brilliant.", "answer": "which", "options": ["who","which","where"] },
    { question: 'The teacher ___ teaches maths is Mr. Brown.', answer: 'who', options: ['which', 'who', 'where'] },
    { "question": "I know a place ___ sells great coffee.", "answer": "that", "options": ["that","where","who"] },
    { question: 'He bought a car ___ color is red.', answer: 'whose', options: ['whose', 'which', 'who'] },
    { question: 'She lives in a town ___ has a river.', answer: 'that', options: ['that', 'where', 'who'] },
    { "question": "The woman ___ I spoke to was helpful.", "answer": "who", "options": ["who","which","whose"] },
    { question: 'This is the park ___ we used to play.', answer: 'where', options: ['that', 'which', 'where'] },
    { "question": "He repaired the watch ___ was broken.", "answer": "which", "options": ["where","which","who"] },
    { "question": "Students ___ study hard usually succeed.", "answer": "who", "options": ["which","who","whose"] },
    { question: 'The artist ___ paintings are famous lives nearby.', answer: 'whose', options: ['whose', 'who', 'which'] },
    { "question": "She gave me the keys ___ I had lost.", "answer": "that", "options": ["where","that","who"] },
    { "question": "The restaurant ___ we went closed early.", "answer": "where", "options": ["which","that","where"] },
    { "question": "I met a girl ___ can speak five languages.", "answer": "who", "options": ["who","which","whose"] },
    { "question": "The book ___ she recommended is sold out.", "answer": "which", "options": ["which","who","where"] },
    { question: 'Do you remember the day ___ we first met?', answer: 'when', options: ['where', 'when', 'which'] },
    { question: 'They adopted a dog ___ tail was injured.', answer: 'whose', options: ['whose', 'which', 'who'] },
    { question: 'Here is the office ___ I work.', answer: 'where', options: ['that', 'which', 'where'] },
    { "question": "That is the musician ___ songs everyone loves.", "answer": "whose", "options": ["who","whose","which"] },
    { "question": "The vase ___ was on the table is antique.", "answer": "that", "options": ["where","that","who"] },
    { "question": "Find the person ___ knows the answer.", "answer": "who", "options": ["who","which","whose"] }
  ]
};

export default RelativePronounsGrammar;

const PresentPerfectGrammar = {
  id: '6',
  title: 'Present Perfect',
  description: 'Learn how to use the present perfect tense',
  imageUrl: 'https://wretggbpaejzjdilemit.supabase.co/storage/v1/object/public/lesson-images/15274719ab/present-perfect.webp',
  textContent: {
    cards: [
      {
        eyebrow: 'À quoi ça sert',
        paragraph: "Dire ce que j'ai déjà fait dans ma vie.",
        tip: 'Formule : sujet + have au présent + participe passé.',
        columns: [
          {
            label: '1/ Je repère le sujet et / ou le pronom',
            accent: 'blue',
            rows: ['I', 'You', 'He / She / It', 'We', 'They'],
          },
          {
            label: '2/ Je conjugue HAVE au présent',
            accent: 'coral',
            rows: ['have (not)', 'have (not)', '**has** (not)', 'have (not)', 'have (not)'],
          },
          {
            label: '3/ Je trouve le participe passé du verbe',
            accent: 'teal',
            rows: ['Verbe régulier : **+ED**', 'Verbe irrégulier : **par cœur**'],
          },
        ],
        examples: [
          { en: '**I have talked** with the King.', fr: 'J\'ai parlé au roi.' },
          { en: '**Emma has seen** dolphins.', fr: 'Emma a vu des dauphins.' },
        ],
      },
      {
        eyebrow: 'La forme négative',
        paragraph: "On utilise **haven't** ou **hasn't** + participe passé.",
        examples: [
          { en: "**I haven't spoken** to him.", fr: 'Je ne lui ai pas parlé.' },
          { en: "**They haven't watched** bears.", fr: "Ils n'ont pas regardé d'ours." },
        ],
      },
    ],
  },
  translateExercises: [
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ils ne sont jamais allés à Paris.",
    answer: "They have never been to Paris.",
    wordBank: ["They", "have", "never", "been", "to", "Paris.", "has"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Elle a fini son livre.",
    answer: "She has finished her book.",
    wordBank: ["She", "has", "finished", "her", "book.", "have"]
  },
  {
    type: "translate",
    question: "Translate into English.",
    prompt: "Nous avons déjà pris le bus.",
    answer: "We have already taken the bus.",
    wordBank: ["We","have","already","taken","the","bus.","has"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Il a mangé une pomme.",
    answer: "He has eaten an apple.",
    wordBank: ["He", "has", "eaten", "an", "apple.", "have"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ils ont vécu ici.",
    answer: "They have lived here.",
    wordBank: ["They", "have", "lived", "here.", "has"]
  },
  {
    type: "translate",
    question: "Translate into English.",
    prompt: "Elle est déjà partie.",
    answer: "She has already left.",
    wordBank: ["She","has","already","left.","have"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Nous avons été très calmes.",
    answer: "We have been very calm.",
    wordBank: ["We", "have", "been", "very", "calm.", "has"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Vous avez vu le film.",
    answer: "You have seen the movie.",
    wordBank: ["You", "have", "seen", "the", "movie.", "has"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ils ont perdu leurs clés.",
    answer: "They have lost their keys.",
    wordBank: ["They", "have", "lost", "their", "keys.", "has"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Il a lu le message.",
    answer: "He has read the message.",
    wordBank: ["He", "has", "read", "the", "message.", "have"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Nous avons fini le jeu.",
    answer: "We have finished the game.",
    wordBank: ["We", "have", "finished", "the", "game.", "has"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Elles ont terminé le projet.",
    answer: "They have completed the project.",
    wordBank: ["They", "have", "completed", "the", "project.", "has"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Le train est arrivé.",
    answer: "The train has arrived.",
    wordBank: ["The", "train", "has", "arrived.", "have"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Mes amis ont mangé la pizza.",
    answer: "My friends have eaten the pizza.",
    wordBank: ["My", "friends", "have", "eaten", "the", "pizza.", "has"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ils ont nettoyé la cuisine.",
    answer: "They have cleaned the kitchen.",
    wordBank: ["They", "have", "cleaned", "the", "kitchen.", "has"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Nous avons entendu la chanson.",
    answer: "We have heard the song.",
    wordBank: ["We", "have", "heard", "the", "song.", "has"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Elle a passé deux heures ici.",
    answer: "She has spent two hours here.",
    wordBank: ["She", "has", "spent", "two", "hours", "here.", "have"]
  },
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Ils ont voyagé en Espagne.",
    answer: "They have traveled to Spain.",
    wordBank: ["They", "have", "traveled", "to", "Spain.", "has"]
  },
  {
  type: 'translate',
  question: 'Translate into English.',
  prompt: "J'ai travaillé dans un restaurant.",
  answer: "I have worked in a restaurant.",
  wordBank: ["I", "have", "worked", "in", "a", "restaurant.", "has"]
},
{
  type: 'translate',
  question: 'Translate into English.',
  prompt: "Elle a aidé des clients.",
  answer: "She has helped customers.",
  wordBank: ["She", "has", "helped", "customers.", "have"]
},
{
  type: 'translate',
  question: 'Translate into English.',
  prompt: "Ils ont vendu des vêtements.",
  answer: "They have sold clothes.",
  wordBank: ["They", "have", "sold", "clothes.", "has"]
},
{
  type: 'translate',
  question: 'Translate into English.',
  prompt: "Nous avons travaillé en équipe.",
  answer: "We have worked in a team.",
  wordBank: ["We", "have", "worked", "in", "a", "team.", "has"]
},
{
  type: 'translate',
  question: 'Translate into English.',
  prompt: "Il a répondu au téléphone.",
  answer: "He has answered the phone.",
  wordBank: ["He", "has", "answered", "the", "phone.", "have"]
},
{
  type: 'translate',
  question: 'Translate into English.',
  prompt: "Tu as organisé des dossiers.",
  answer: "You have organized files.",
  wordBank: ["You", "have", "organized", "files.", "has"]
},
{
  type: 'translate',
  question: 'Translate into English.',
  prompt: "Elle a préparé des cafés.",
  answer: "She has prepared coffees.",
  wordBank: ["She", "has", "prepared", "coffees.", "have"]
},
{
  type: 'translate',
  question: 'Translate into English.',
  prompt: "Ils ont nettoyé le bureau.",
  answer: "They have cleaned the office.",
  wordBank: ["They", "have", "cleaned", "the", "office.", "has"]
},
{
  type: 'translate',
  question: 'Translate into English.',
  prompt: "J'ai appris de nouvelles compétences.",
  answer: "I have learned new skills.",
  wordBank: ["I", "have", "learned", "new", "skills.", "has"]
},
{
  type: 'translate',
  question: 'Translate into English.',
  prompt: "Il a utilisé un ordinateur.",
  answer: "He has used a computer.",
  wordBank: ["He", "has", "used", "a", "computer.", "have"]
},
  {
    type: 'translate',
    question: 'Translate into English.',
    prompt: "Nous avons peint la porte.",
    answer: "We have painted the door.",
    wordBank: ["We", "have", "painted", "the", "door.", "has"]
  },
  {
    type: "translate",
    question: "Translate into English.",
    prompt: "Il n'a jamais étudié le japonais.",
    answer: "He has never studied Japanese.",
    wordBank: ["He","has","never","studied","Japanese.","have"]
  }
],

  exercises: [
    { question: "I ___ ___ to Paris. (never/be)", answer: "have never been", options: ["has never been", "have never been", "had never been", "am never been"] },
    { question: "She ___ already ___ her homework. (finish)", answer: "has finished", options: ["have finished", "has finished", "had finished", "is finished"] },
    { question: "They ___ ___ three tests this week. (take)", answer: "have taken", options: ["has taken", "have taken", "had taken", "are taken"] },
    { question: "He ___ just ___ lunch. (eat)", answer: "has eaten", options: ["have eaten", "has eaten", "had eaten", "is eaten"] },
    { question: "We ___ ___ here since 2010. (live)", answer: "have lived", options: ["has lived", "have lived", "had lived", "are lived"] },
    { question: "The train ___ already ___. (leave)", answer: "has left", options: ["have left", "has left", "had left", "is left"] },
    { question: "___ you ever ___ to Japan? (be)", answer: "Have been", options: ["Has been", "Have been", "Had been", "Are been"] },
    { question: "They ___ not ___ the movie yet. (see)", answer: "have seen", options: ["has seen", "have seen", "had seen", "are seen"] },
    { question: "I ___ ___ my keys. (lose)", answer: "have lost", options: ["has lost", "have lost", "had lost", "am lost"] },
    { question: "She ___ ___ three books this week. (read)", answer: "has read", options: ["has read", "have read", "had read", "is read"] },
    { question: "We ___ ___ our lunch. (finish)", answer: "have finished", options: ["has finished", "have finished", "had finished", "are finished"] },
    { question: "The students ___ ___ their exams. (complete)", answer: "have completed", options: ["has completed", "have completed", "had completed", "are completed"] },
    { question: "He ___ just ___ home. (arrive)", answer: "has arrived", options: ["have arrived", "has arrived", "had arrived", "is arrived"] },
    { question: "I ___ never ___ sushi. (eat)", answer: "have eaten", options: ["has eaten", "have eaten", "had eaten", "am eaten"] },
    { question: "They ___ ___ the room. (clean)", answer: "have cleaned", options: ["has cleaned", "have cleaned", "had cleaned", "are cleaned"] },
    { question: "___ you ___ the news? (hear)", answer: "Have heard", options: ["Has heard", "Have heard", "Had heard", "Are heard"] },
    { question: "She ___ ___ all her money. (spend)", answer: "has spent", options: ["has spent", "have spent", "had spent", "is spent"] },
    { question: "We ___ ___ to many countries. (travel)", answer: "have traveled", options: ["has traveled", "have traveled", "had traveled", "are traveled"] },
    { question: "The dog ___ ___ its food. (eat)", answer: "has eaten", options: ["has eaten", "have eaten", "had eaten", "is eaten"] },
    { question: "I ___ already ___ my work. (finish)", answer: "have finished", options: ["has finished", "have finished", "had finished", "am finished"] },
    { question: "They ___ ___ the house. (paint)", answer: "have painted", options: ["has painted", "have painted", "had painted", "are painted"] },
    { question: "He ___ ___ English for five years. (study)", answer: "has studied", options: ["has studied", "have studied", "had studied", "is studied"] },
    { question: "We ___ never ___ a lion. (see)", answer: "have seen", options: ["has seen", "have seen", "had seen", "are seen"] },
    { question: "She ___ just ___ the door. (close)", answer: "has closed", options: ["has closed", "have closed", "had closed", "is closed"] },
    { question: "I ___ ___ my best friend since this morning. (not/see)", answer: "have not seen", options: ["has not seen", "have not seen", "had not seen", "am not seen"] },
    { "question": "They ___ (not finish) their work yet.", "answer": "haven't finished", "options": ["haven't finished","didn't finished","not finished","hasn't finished"] },
  { "question": "She ___ (not be) to Paris.", "answer": "hasn't been", "options": ["hasn't been","didn't been","not been","haven't been"] },
  { "question": "I ___ (not see) that movie.", "answer": "haven't seen", "options": ["haven't seen","didn't seen","not seen","hasn't seen"] },
  { "question": "We ___ (not eat) lunch.", "answer": "haven't eaten", "options": ["haven't eaten","didn't eaten","not eaten","hasn't eaten"] },
  { "question": "She ___ (not visit) London.", "answer": "hasn't visited", "options": ["hasn't visited","didn't visited","not visited","haven't visited"] },
  { "question": "They ___ (not start) the project.", "answer": "haven't started", "options": ["haven't started","didn't started","not started","hasn't started"] },
  { "question": "He ___ (not finish) his homework.", "answer": "hasn't finished", "options": ["hasn't finished","didn't finished","not finished","haven't finished"] },
  { "question": "We ___ (not meet) before.", "answer": "haven't met", "options": ["haven't met","didn't met","not met","hasn't met"] },
  { "question": "I ___ (not hear) the news.", "answer": "haven't heard", "options": ["haven't heard","didn't heard","not heard","hasn't heard"] },
  { "question": "He ___ (not call) you.", "answer": "hasn't called", "options": ["hasn't called","didn't called","not called","haven't called"] },
  { "question": "She ___ (not try) sushi before.", "answer": "hasn't tried", "options": ["hasn't tried","didn't tried","not tried","haven't tried"] },
  { "question": "You ___ (not finish) reading that book.", "answer": "haven't finished", "options": ["haven't finished","didn't finished","not finished","hasn't finished"] },
  { "question": "They ___ (not arrive) yet.", "answer": "haven't arrived", "options": ["haven't arrived","didn't arrived","not arrived","hasn't arrived"] },
  { "question": "She ___ (not complete) the course.", "answer": "hasn't completed", "options": ["hasn't completed","didn't completed","not completed","haven't completed"] },
  { "question": "We ___ (not decide) yet.", "answer": "haven't decided", "options": ["haven't decided","didn't decided","not decided","hasn't decided"] },
  { "question": "They ___ (not finish) the assignment.", "answer": "haven't finished", "options": ["haven't finished","didn't finished","not finished","hasn't finished"] },
  { "question": "I ___ (not eat) breakfast.", "answer": "haven't eaten", "options": ["haven't eaten","didn't eaten","not eaten","hasn't eaten"] },
  { "question": "You ___ (not see) that film.", "answer": "haven't seen", "options": ["haven't seen","didn't seen","not seen","hasn't seen"] },
  { "question": "He ___ (not sleep) well.", "answer": "hasn't slept", "options": ["hasn't slept","didn't slept","not slept","haven't slept"] },
  { "question": "We ___ (not discuss) this before.", "answer": "haven't discussed", "options": ["haven't discussed","didn't discussed","not discussed","hasn't discussed"] },
  { "question": "She ___ (not read) the article.", "answer": "hasn't read", "options": ["hasn't read","didn't read","not read","haven't read"] },
  { "question": "They ___ (not meet) him before.", "answer": "haven't met", "options": ["haven't met","didn't met","not met","hasn't met"] },
  { "question": "They ___ (not start) class.", "answer": "haven't started", "options": ["haven't started","didn't started","not started","hasn't started"] },
  { "question": "She ___ (not try) this dish.", "answer": "hasn't tried", "options": ["hasn't tried","didn't tried","not tried","haven't tried"] },
  { "question": "We ___ (not receive) mail.", "answer": "haven't received", "options": ["haven't received","didn't received","not received","hasn't received"] }

 
  ]
};

export default PresentPerfectGrammar;

const EmotionsVocab = {
  id: '34',
  title: 'Emotions',
  description: 'Learn vocabulary related to feelings and emotions',
  imageUrl: 'https://wretggbpaejzjdilemit.supabase.co/storage/v1/object/public/lesson-images/15274719ab/emotions.webp',
  thumbnail: require('../../assets/thumbnails/emotions-easy-thumbnail.png'),
  flashcards:[
    {
      category: 'Positive Emotions 🙂',
      words: [
        { english: 'Happy', french: 'Heureux' },
        { english: 'Excited', french: 'Impatient, Qui a hâte' },
        { english: 'Enthusiastic', french: 'Enthousiaste' },
        { english: 'Surprised', french: 'Surpris' },
        { english: 'Proud', french: 'Fier' }
      ]
    },
    {
      category: 'Negative Emotions 😟',
      words: [
        { english: 'Sad', french: 'Triste' },
        { english: 'Unhappy', french: 'Malheureux' },
        { english: 'Angry', french: 'En colère' },
        { english: 'Furious', french: 'Furieux' },
        { english: 'Scared', french: 'Effrayé' },
        { english: 'Afraid', french: 'Apeuré' },
        { english: 'Nervous', french: 'Nerveux' },
        { english: 'Tired', french: 'Fatigué' }
      ]
    }
  ]
};

export default EmotionsVocab;

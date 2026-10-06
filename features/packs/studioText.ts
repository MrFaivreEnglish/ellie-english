import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Everything a teacher reads in Ellie Studio, in English and French. Plurals use two keys:
// "key_one" (count is 1) and "key_other"; the code asks for plain "key" with { count }.

const en = {
  // Shared
  studio: 'Studio',
  signOut: 'Sign out',
  signOutAs: 'Sign out ({username})',
  signOutUnsaved: 'You have unpublished changes. Sign out anyway? They stay saved in this browser.',
  tryAgain: 'Try again',
  cancel: 'Cancel',
  remove: 'Remove',
  edit: 'Edit',
  replace: 'Replace',
  save: 'Save',
  copied: 'Copied',
  close: 'Close',
  moveUp: 'Move up',
  moveDown: 'Move down',
  themeToLight: 'Switch to light mode',
  themeToDark: 'Switch to dark mode',
  loadError: 'Could not load your Ellie.',
  somethingWrong: 'Something went wrong. Try again.',

  // Sign-in
  loginTitle: 'Ellie Studio',
  loginIntroSignIn: 'Sign in to build your own version of Ellie for your students.',
  loginIntroCreate: 'Create your account. It is free while we test, and you can start building right away.',
  username: 'Username',
  password: 'Password',
  signIn: 'Sign in',
  createAccount: 'Create account',
  noAccount: 'No account yet? Create one',
  haveAccount: 'I already have an account',

  // Starting
  registerTitle: 'Build your own Ellie',
  registerIntro: 'Choose lessons, add your own, and get a link for your students. It is free while we test.',
  rulesTitle: 'The rules, in short',
  rule1: 'Ellie and its lessons belong to Mr Faivre. You may use them with your own students inside your Ellie. You may not copy, resell or share them elsewhere.',
  rule2: 'What you create (your lessons, pictures and chapters) stays yours. You allow Ellie to store it and show it to your students.',
  rule3: 'Only upload material you have the right to use.',
  rule4: 'Your students are often minors: do not collect their personal data through your Ellie.',
  rule5: 'Access is free while we test. Paid access may come later, and you will be told first.',
  acceptRules: 'I have read and accept these rules',
  startBuilding: 'Start building my Ellie',
  starting: 'Starting…',
  couldNotStart: 'Could not start',
  setupTitle: 'Set up your Ellie',
  setupIntro: 'You get your own version of Ellie, with lessons for all your groups. Choose the name your students will see.',
  namePlaceholder: 'For example: Mr Dupont',
  createMyEllie: 'Create my Ellie',
  couldNotSetup: 'Could not set up your Ellie',
  suspendedTitle: 'Your access is paused',
  suspendedBody: 'Your Ellie is paused for now. Contact Mr Faivre to get your access back.',

  // Navigation
  navHome: 'Your Ellie',
  navHomeHint: 'Link and set-up',
  navLibrary: 'Lesson library',
  navLibraryHint: '{count} of {total} chosen',
  navMine: 'Your lessons',
  navMineEmpty: 'Add your own words',
  navMineHint_one: '{count} added',
  navMineHint_other: '{count} added',
  navChapters: 'Chapters',
  navChaptersEmpty: 'Link your sheets',
  navChaptersHint_one: '{count} added',
  navChaptersHint_other: '{count} added',
  navGrammar: 'Grammar',
  navGrammarAll: 'All topics on',
  navGrammarHidden_one: '{count} topic hidden',
  navGrammarHidden_other: '{count} topics hidden',
  navTeachers: 'Teachers',
  navTeachersHint: 'Manage access',

  // Your Ellie page
  homeTitle: 'Your Ellie',
  homeSubtitle: 'Your own version of Ellie, for all your groups. Set how students see you, then share your link.',
  howSeen: 'How students see you',
  yourName: 'Your name',
  welcomeLabel: 'Welcome message (optional)',
  welcomePlaceholder: 'For example: Welcome to our English class. Revise a little every day!',
  welcomeHelp: "Shown at the top of your students' home screen. The preview on the right updates as you type.",
  shareTitle: 'Share with your students',
  linkLabel: 'Link',
  shareHelp: 'Send this link to your students. Ellie opens as your own version and remembers it. They type nothing. Grammar is the same for everyone.',
  copyLink: 'Copy link',
  seeAsStudent: 'See it as a student',
  printSheet: 'Print a sheet for the board',
  qrAlt: 'QR code for your link',
  teacherCode: 'Teacher code',
  codeHelp: 'Only needed if a student uses the Ellie app instead of the link: Settings, then Teacher code.',
  copyCode: 'Copy code',
  stepsTitle: 'Set up in three steps',
  step1Title: 'Choose your lessons',
  step1Done_one: '{count} lesson chosen from the library',
  step1Done_other: '{count} lessons chosen from the library',
  step1Todo: 'Pick lessons from the library',
  step2Title: 'Add your chapters and words',
  step2Done: 'Your own content is added',
  step2Todo: 'Link your sheets and add your own vocabulary',
  step3Title: 'Publish and share your link',
  step3Done: 'Published. Send your link to your students.',
  step3Todo: 'Publish, then send your link to your students',
  statsTitle: 'Your students',
  statsWeek_one: '{count} opening in the last 7 days',
  statsWeek_other: '{count} openings in the last 7 days',
  statsNone: 'No openings yet. They appear here once students use your link.',
  statsNote: 'Counts how many times Ellie was opened each day on a device. No student is identified.',

  // Preview phone
  yourTeacher: 'Your teacher',
  previewHeading: 'What students see',
  yourNameFallback: 'Your name',
  vocabularyHeading: 'Vocabulary',
  grammarHeading: 'Grammar',
  pickToSee: 'Pick lessons to see them here.',
  moreLessons: '+ {count} more lessons',
  grammarTopics: '{count} of {total} topics',

  // Library
  libTitle: 'Lesson library',
  libSubtitle: 'Tick the vocabulary lessons your students should have. They stay linked to the original, so improvements reach your students too.',
  searchLessons: 'Search lessons',
  filterAll: 'All lessons ({count})',
  filterChosen: 'Chosen ({count})',
  selectAll: 'Select all',
  clearAll: 'Clear all',
  countOf: '{count} of {total}',
  words_one: '{count} word',
  words_other: '{count} words',
  noneChosen: 'You have not chosen any lesson yet.',
  noMatch: 'No lesson matches this search.',
  preview: 'Preview',
  addToEllie: 'Add to my Ellie',
  removeFromEllie: 'Remove from my Ellie',
  inYourEllie: 'In your Ellie',

  // Your lessons
  mineTitle: 'Your lessons',
  mineSubtitle: 'Create your own vocabulary lessons, with your own pictures. Paste a word list from a spreadsheet: one word per line, with the translation after a tab, a comma or a semicolon.',
  newLesson: 'New lesson',
  editLesson: 'Edit lesson',
  lessonTitlePlaceholder: 'Lesson title',
  wordsPlaceholder: 'pea, pois\ncarrot, carotte\nleek, poireau',
  wordsFound_one: '{count} word found',
  wordsFound_other: '{count} words found',
  wordsHint: 'Your words are counted here as you type.',
  importFile: 'Import a spreadsheet (CSV)',
  importDone_one: '{count} word imported from the file.',
  importDone_other: '{count} words imported from the file.',
  importEmpty: 'No words found in this file. It needs two columns: the English word and its translation.',
  cardPicture: 'Card picture',
  cardPictureHint: 'Small picture on your lesson card in the vocabulary list.',
  lessonImage: 'Lesson image',
  lessonImageHint: 'The picture or sheet students see inside the lesson, for example your word sheet.',
  uploadPicture: 'Upload a picture',
  uploadFailed: 'Upload failed. Try again.',
  saveChanges: 'Save changes',
  lessonsAdded: 'Lessons you added',
  duplicate: 'Duplicate',
  copySuffix: '(copy)',

  // Chapters
  chaptersTitle: 'Chapters',
  chaptersSubtitle: "Chapters appear on your students' Lessons tab, grouped by level. Link your own sheet or page, and optionally a vocabulary lesson to revise with it.",
  addChapterTitle: 'Add a chapter',
  levelPlaceholder: 'Level or group, for example 6B',
  chapterTitlePlaceholder: 'Chapter title',
  urlPlaceholder: 'Link to your sheet (https://...)',
  urlProblem: 'The link must start with http:// or https://',
  linkedLabel: 'Vocabulary lesson to open with it (optional)',
  addChapter: 'Add chapter',
  opens: 'Opens: {title}',
  renameGroup: 'Rename group',
  groupNamePlaceholder: 'New group name',

  // Grammar
  grammarTitle: 'Grammar your students see',
  grammarIntro: 'Every topic is on by default. Untick the topics you have not taught yet; students will not see them in Grammar or in search.',

  // Publishing
  pubDirty: 'You have changes students cannot see yet.',
  pubDone: 'Published. Your students have the latest version.',
  pubEmpty: 'Nothing to publish yet. Choose some lessons first.',
  publish: 'Publish to my students',
  publishing: 'Publishing…',
  couldNotPublish: 'Could not publish',
  reviewTitle: 'Before you publish',
  publishAnyway: 'Publish anyway',
  goBack: 'Go back and fix',
  warnNoName: 'You have not set your name, so students will see an empty name.',
  warnEmpty: 'You have not chosen any lesson or added any chapter yet. Students will see an empty Ellie.',
  warnNoPicture_one: 'This lesson has no card picture: {titles}{more}.',
  warnNoPicture_other: 'These lessons have no card picture: {titles}{more}.',
  warnBroken_one: 'This chapter opens a lesson that is not in your Ellie: {titles}{more}.',
  warnBroken_other: 'These chapters open a lesson that is not in your Ellie: {titles}{more}.',
  andMore: ' and {count} more',
  draftFound: 'We found unpublished changes from your last visit.',
  restore: 'Restore',
  discard: 'Discard',
  leaveWarning: 'You have unpublished changes.',

  // Print sheet
  printHeading: 'Revise with Ellie',
  printClassOf: "{name}'s English class",
  printOurClass: 'Our English class',
  printScan: 'Scan with your phone, or open this link:',
  printCode: 'Or type this code in Ellie, Settings, Teacher code:',

  // Original Ellie (owner)
  workspaceOriginal: 'Original Ellie',
  workspaceTeacher: 'My teacher version',
  navOriginal: 'Original Ellie',
  navOriginalHint: 'Overview',
  originalTitle: 'Your original Ellie',
  originalSubtitle: 'The Ellie all your students already use. The lessons built into the app stay as they are. Add new lessons and chapters here, and they appear for everyone as soon as you publish.',
  originalAddedTitle: 'Added with Studio',
  originalCounts: '{lessons} lessons · {chapters} chapters',
  originalNothing: 'Nothing added yet. Open "Your lessons" or "Chapters" to add something.',
  originalOpen: 'Open the original Ellie',
  originalHowTitle: 'How it works',
  originalHow1: 'A lesson you add appears in the Vocabulary list, under the category you choose.',
  originalHow2: 'A chapter you add appears at the end of its level (6e, 5e...). You cannot move chapters that already have a fixed place.',
  originalHow3: 'Publishing updates every student right away, without a new version of the app.',
  liveConfirmTitle: 'Publish to all students?',
  liveConfirmBody: 'This updates the original Ellie for every student right away.',
  liveDone: 'Published. All your students have the latest version.',
  liveEmpty: 'Add a lesson or a chapter, then publish.',
  liveLoadError: 'Could not load the original Ellie.',
  categoryLabel: 'Category',
  categoryPlaceholder: 'Custom',
  categoryHelp: 'Students see the lesson under this heading in Vocabulary. Pick an existing one or type a new name.',
  descriptionLabel: 'Short description (optional)',
  descriptionPlaceholder: 'One sentence about the lesson',
  existingLevels: 'Existing levels',
  fixedPlace: 'Fixed place {count}',

  // Admin
  adminTitle: 'Teachers',
  adminSubtitle: 'Everyone who builds an Ellie. Pause a teacher to stop their Ellie from being served, or delete them.',
  adminEmpty: 'No teachers yet.',
  adminActive: 'Active',
  adminSuspended: 'Paused',
  adminLastPublished: 'Last published {date}',
  adminNeverPublished: 'Never published',
  adminContent: '{library} library lessons · {own} own lessons · {chapters} chapters',
  adminOpens: '{count} openings (7 days)',
  adminSuspend: 'Pause',
  adminRestore: 'Restore access',
  adminDelete: 'Delete',
  adminConfirmSuspend: 'Pause this teacher? Their students will stop seeing their Ellie until you restore access.',
  adminConfirmDelete: "Delete this teacher and their Ellie for good? Their students' links will stop working. This cannot be undone.",
  adminYou: 'You',
};

const fr: Record<keyof typeof en, string> = {
  studio: 'Studio',
  signOut: 'Se déconnecter',
  signOutAs: 'Se déconnecter ({username})',
  signOutUnsaved: 'Vous avez des modifications non publiées. Se déconnecter quand même ? Elles restent enregistrées dans ce navigateur.',
  tryAgain: 'Réessayer',
  cancel: 'Annuler',
  remove: 'Supprimer',
  edit: 'Modifier',
  replace: 'Remplacer',
  save: 'Enregistrer',
  copied: 'Copié',
  close: 'Fermer',
  moveUp: 'Monter',
  moveDown: 'Descendre',
  themeToLight: 'Passer en mode clair',
  themeToDark: 'Passer en mode sombre',
  loadError: 'Impossible de charger votre Ellie.',
  somethingWrong: 'Une erreur est survenue. Réessayez.',

  loginTitle: 'Ellie Studio',
  loginIntroSignIn: 'Connectez-vous pour construire votre propre version d’Ellie pour vos élèves.',
  loginIntroCreate: 'Créez votre compte. C’est gratuit pendant la phase de test et vous pouvez commencer tout de suite.',
  username: 'Nom d’utilisateur',
  password: 'Mot de passe',
  signIn: 'Se connecter',
  createAccount: 'Créer le compte',
  noAccount: 'Pas encore de compte ? Créez-en un',
  haveAccount: 'J’ai déjà un compte',

  registerTitle: 'Construisez votre propre Ellie',
  registerIntro: 'Choisissez des leçons, ajoutez les vôtres et obtenez un lien pour vos élèves. C’est gratuit pendant la phase de test.',
  rulesTitle: 'Les règles, en bref',
  rule1: 'Ellie et ses leçons appartiennent à M. Faivre. Vous pouvez les utiliser avec vos propres élèves dans votre Ellie. Vous ne pouvez pas les copier, les revendre ni les partager ailleurs.',
  rule2: 'Ce que vous créez (vos leçons, images et chapitres) reste à vous. Vous autorisez Ellie à le stocker et à le montrer à vos élèves.',
  rule3: 'Ne téléversez que du contenu que vous avez le droit d’utiliser.',
  rule4: 'Vos élèves sont souvent mineurs : ne collectez pas leurs données personnelles via votre Ellie.',
  rule5: 'L’accès est gratuit pendant la phase de test. Un accès payant pourra venir plus tard, et vous en serez informé(e) avant.',
  acceptRules: 'J’ai lu et j’accepte ces règles',
  startBuilding: 'Commencer à créer mon Ellie',
  starting: 'Démarrage…',
  couldNotStart: 'Impossible de démarrer',
  setupTitle: 'Configurez votre Ellie',
  setupIntro: 'Vous obtenez votre propre version d’Ellie, avec des leçons pour tous vos groupes. Choisissez le nom que verront vos élèves.',
  namePlaceholder: 'Par exemple : M. Dupont',
  createMyEllie: 'Créer mon Ellie',
  couldNotSetup: 'Impossible de configurer votre Ellie',
  suspendedTitle: 'Votre accès est suspendu',
  suspendedBody: 'Votre Ellie est suspendue pour le moment. Contactez M. Faivre pour retrouver votre accès.',

  navHome: 'Votre Ellie',
  navHomeHint: 'Lien et réglages',
  navLibrary: 'Bibliothèque de leçons',
  navLibraryHint: '{count} sur {total} choisies',
  navMine: 'Vos leçons',
  navMineEmpty: 'Ajoutez vos propres mots',
  navMineHint_one: '{count} ajoutée',
  navMineHint_other: '{count} ajoutées',
  navChapters: 'Chapitres',
  navChaptersEmpty: 'Liez vos fiches',
  navChaptersHint_one: '{count} ajouté',
  navChaptersHint_other: '{count} ajoutés',
  navGrammar: 'Grammaire',
  navGrammarAll: 'Tous les thèmes affichés',
  navGrammarHidden_one: '{count} thème masqué',
  navGrammarHidden_other: '{count} thèmes masqués',
  navTeachers: 'Enseignants',
  navTeachersHint: 'Gérer les accès',

  homeTitle: 'Votre Ellie',
  homeSubtitle: 'Votre propre version d’Ellie, pour tous vos groupes. Réglez ce que voient vos élèves, puis partagez votre lien.',
  howSeen: 'Ce que voient vos élèves',
  yourName: 'Votre nom',
  welcomeLabel: 'Message d’accueil (facultatif)',
  welcomePlaceholder: 'Par exemple : Bienvenue en cours d’anglais. Révisez un peu chaque jour !',
  welcomeHelp: 'Affiché en haut de l’écran d’accueil de vos élèves. L’aperçu à droite se met à jour pendant que vous écrivez.',
  shareTitle: 'Partager avec vos élèves',
  linkLabel: 'Lien',
  shareHelp: 'Envoyez ce lien à vos élèves. Ellie s’ouvre dans votre version et s’en souvient. Ils n’ont rien à saisir. La grammaire est la même pour tout le monde.',
  copyLink: 'Copier le lien',
  seeAsStudent: 'Voir comme un élève',
  printSheet: 'Imprimer une fiche pour le tableau',
  qrAlt: 'QR code de votre lien',
  teacherCode: 'Code enseignant',
  codeHelp: 'Utile seulement si un élève utilise l’application Ellie au lieu du lien : Réglages, puis Code enseignant.',
  copyCode: 'Copier le code',
  stepsTitle: 'Configuration en trois étapes',
  step1Title: 'Choisissez vos leçons',
  step1Done_one: '{count} leçon choisie dans la bibliothèque',
  step1Done_other: '{count} leçons choisies dans la bibliothèque',
  step1Todo: 'Choisissez des leçons dans la bibliothèque',
  step2Title: 'Ajoutez vos chapitres et vos mots',
  step2Done: 'Votre propre contenu est ajouté',
  step2Todo: 'Liez vos fiches et ajoutez votre propre vocabulaire',
  step3Title: 'Publiez et partagez votre lien',
  step3Done: 'Publié. Envoyez votre lien à vos élèves.',
  step3Todo: 'Publiez, puis envoyez votre lien à vos élèves',
  statsTitle: 'Vos élèves',
  statsWeek_one: '{count} ouverture ces 7 derniers jours',
  statsWeek_other: '{count} ouvertures ces 7 derniers jours',
  statsNone: 'Aucune ouverture pour l’instant. Elles apparaîtront ici dès que vos élèves utiliseront votre lien.',
  statsNote: 'Compte combien de fois Ellie est ouverte chaque jour sur un appareil. Aucun élève n’est identifié.',

  yourTeacher: 'Votre enseignant',
  previewHeading: 'Ce que voient les élèves',
  yourNameFallback: 'Votre nom',
  vocabularyHeading: 'Vocabulaire',
  grammarHeading: 'Grammaire',
  pickToSee: 'Choisissez des leçons pour les voir ici.',
  moreLessons: '+ {count} autres leçons',
  grammarTopics: '{count} thèmes sur {total}',

  libTitle: 'Bibliothèque de leçons',
  libSubtitle: 'Cochez les leçons de vocabulaire que vos élèves doivent avoir. Elles restent liées à l’original : les améliorations arrivent aussi chez vos élèves.',
  searchLessons: 'Rechercher une leçon',
  filterAll: 'Toutes les leçons ({count})',
  filterChosen: 'Choisies ({count})',
  selectAll: 'Tout sélectionner',
  clearAll: 'Tout effacer',
  countOf: '{count} sur {total}',
  words_one: '{count} mot',
  words_other: '{count} mots',
  noneChosen: 'Vous n’avez encore choisi aucune leçon.',
  noMatch: 'Aucune leçon ne correspond à cette recherche.',
  preview: 'Aperçu',
  addToEllie: 'Ajouter à mon Ellie',
  removeFromEllie: 'Retirer de mon Ellie',
  inYourEllie: 'Dans votre Ellie',

  mineTitle: 'Vos leçons',
  mineSubtitle: 'Créez vos propres leçons de vocabulaire, avec vos propres images. Collez une liste de mots depuis un tableur : un mot par ligne, avec la traduction après une tabulation, une virgule ou un point-virgule.',
  newLesson: 'Nouvelle leçon',
  editLesson: 'Modifier la leçon',
  lessonTitlePlaceholder: 'Titre de la leçon',
  wordsPlaceholder: 'pea, pois\ncarrot, carotte\nleek, poireau',
  wordsFound_one: '{count} mot trouvé',
  wordsFound_other: '{count} mots trouvés',
  wordsHint: 'Vos mots sont comptés ici pendant que vous écrivez.',
  importFile: 'Importer un tableur (CSV)',
  importDone_one: '{count} mot importé depuis le fichier.',
  importDone_other: '{count} mots importés depuis le fichier.',
  importEmpty: 'Aucun mot trouvé dans ce fichier. Il faut deux colonnes : le mot anglais et sa traduction.',
  cardPicture: 'Image de la carte',
  cardPictureHint: 'Petite image sur la carte de votre leçon, dans la liste de vocabulaire.',
  lessonImage: 'Image de la leçon',
  lessonImageHint: 'L’image ou la fiche que les élèves voient dans la leçon, par exemple votre fiche de mots.',
  uploadPicture: 'Téléverser une image',
  uploadFailed: 'Échec du téléversement. Réessayez.',
  saveChanges: 'Enregistrer les modifications',
  lessonsAdded: 'Leçons que vous avez ajoutées',
  duplicate: 'Dupliquer',
  copySuffix: '(copie)',

  chaptersTitle: 'Chapitres',
  chaptersSubtitle: 'Les chapitres apparaissent dans l’onglet Leçons de vos élèves, regroupés par niveau. Liez votre propre fiche ou page et, si vous le souhaitez, une leçon de vocabulaire à réviser avec.',
  addChapterTitle: 'Ajouter un chapitre',
  levelPlaceholder: 'Niveau ou groupe, par exemple 6B',
  chapterTitlePlaceholder: 'Titre du chapitre',
  urlPlaceholder: 'Lien vers votre fiche (https://...)',
  urlProblem: 'Le lien doit commencer par http:// ou https://',
  linkedLabel: 'Leçon de vocabulaire à ouvrir avec (facultatif)',
  addChapter: 'Ajouter le chapitre',
  opens: 'Ouvre : {title}',
  renameGroup: 'Renommer le groupe',
  groupNamePlaceholder: 'Nouveau nom du groupe',

  grammarTitle: 'Grammaire visible par vos élèves',
  grammarIntro: 'Tous les thèmes sont activés par défaut. Décochez ceux que vous n’avez pas encore étudiés : vos élèves ne les verront ni dans Grammaire ni dans la recherche.',

  pubDirty: 'Vous avez des modifications que vos élèves ne voient pas encore.',
  pubDone: 'Publié. Vos élèves ont la dernière version.',
  pubEmpty: 'Rien à publier pour l’instant. Choisissez d’abord des leçons.',
  publish: 'Publier pour mes élèves',
  publishing: 'Publication…',
  couldNotPublish: 'Impossible de publier',
  reviewTitle: 'Avant de publier',
  publishAnyway: 'Publier quand même',
  goBack: 'Retourner corriger',
  warnNoName: 'Vous n’avez pas indiqué votre nom : vos élèves verront un nom vide.',
  warnEmpty: 'Vous n’avez choisi aucune leçon et ajouté aucun chapitre. Vos élèves verront un Ellie vide.',
  warnNoPicture_one: 'Cette leçon n’a pas d’image de carte : {titles}{more}.',
  warnNoPicture_other: 'Ces leçons n’ont pas d’image de carte : {titles}{more}.',
  warnBroken_one: 'Ce chapitre ouvre une leçon qui n’est pas dans votre Ellie : {titles}{more}.',
  warnBroken_other: 'Ces chapitres ouvrent une leçon qui n’est pas dans votre Ellie : {titles}{more}.',
  andMore: ' et {count} autres',
  draftFound: 'Nous avons retrouvé des modifications non publiées de votre dernière visite.',
  restore: 'Restaurer',
  discard: 'Ignorer',
  leaveWarning: 'Vous avez des modifications non publiées.',

  printHeading: 'Révisez avec Ellie',
  printClassOf: 'Le cours d’anglais de {name}',
  printOurClass: 'Notre cours d’anglais',
  printScan: 'Scannez avec votre téléphone, ou ouvrez ce lien :',
  printCode: 'Ou saisissez ce code dans Ellie, Réglages, Code enseignant :',

  workspaceOriginal: 'Ellie d’origine',
  workspaceTeacher: 'Ma version enseignant',
  navOriginal: 'Ellie d’origine',
  navOriginalHint: 'Vue d’ensemble',
  originalTitle: 'Votre Ellie d’origine',
  originalSubtitle: 'L’Ellie que tous vos élèves utilisent déjà. Les leçons intégrées à l’application ne changent pas. Ajoutez ici de nouvelles leçons et de nouveaux chapitres : ils apparaissent pour tout le monde dès que vous publiez.',
  originalAddedTitle: 'Ajouté avec Studio',
  originalCounts: '{lessons} leçons · {chapters} chapitres',
  originalNothing: 'Rien d’ajouté pour l’instant. Ouvrez « Vos leçons » ou « Chapitres » pour ajouter quelque chose.',
  originalOpen: 'Ouvrir l’Ellie d’origine',
  originalHowTitle: 'Comment ça marche',
  originalHow1: 'Une leçon que vous ajoutez apparaît dans la liste de vocabulaire, sous la catégorie que vous choisissez.',
  originalHow2: 'Un chapitre que vous ajoutez apparaît à la fin de son niveau (6e, 5e...). Les chapitres qui ont déjà une place fixe ne peuvent pas être déplacés.',
  originalHow3: 'La publication met à jour tous les élèves tout de suite, sans nouvelle version de l’application.',
  liveConfirmTitle: 'Publier pour tous les élèves ?',
  liveConfirmBody: 'Cela met à jour l’Ellie d’origine pour tous les élèves, immédiatement.',
  liveDone: 'Publié. Tous vos élèves ont la dernière version.',
  liveEmpty: 'Ajoutez une leçon ou un chapitre, puis publiez.',
  liveLoadError: 'Impossible de charger l’Ellie d’origine.',
  categoryLabel: 'Catégorie',
  categoryPlaceholder: 'Custom',
  categoryHelp: 'Les élèves voient la leçon sous ce titre dans Vocabulaire. Choisissez une catégorie existante ou tapez un nouveau nom.',
  descriptionLabel: 'Courte description (facultatif)',
  descriptionPlaceholder: 'Une phrase sur la leçon',
  existingLevels: 'Niveaux existants',
  fixedPlace: 'Place fixe {count}',

  adminTitle: 'Enseignants',
  adminSubtitle: 'Toutes les personnes qui construisent un Ellie. Suspendez un enseignant pour arrêter de servir son Ellie, ou supprimez-le.',
  adminEmpty: 'Aucun enseignant pour l’instant.',
  adminActive: 'Actif',
  adminSuspended: 'Suspendu',
  adminLastPublished: 'Dernière publication : {date}',
  adminNeverPublished: 'Jamais publié',
  adminContent: '{library} leçons de la bibliothèque · {own} leçons perso · {chapters} chapitres',
  adminOpens: '{count} ouvertures (7 jours)',
  adminSuspend: 'Suspendre',
  adminRestore: 'Rétablir l’accès',
  adminDelete: 'Supprimer',
  adminConfirmSuspend: 'Suspendre cet enseignant ? Ses élèves ne verront plus son Ellie tant que vous n’aurez pas rétabli l’accès.',
  adminConfirmDelete: 'Supprimer définitivement cet enseignant et son Ellie ? Les liens de ses élèves cesseront de fonctionner. Cette action est irréversible.',
  adminYou: 'Vous',
};

export type StudioLanguage = 'en' | 'fr';

type Strip<K> = K extends `${infer B}_one` ? B : K extends `${infer B}_other` ? B : K;
export type StudioKey = Strip<keyof typeof en>;
export type StudioVars = Record<string, string | number>;

export const studioDictionaries: Record<StudioLanguage, Record<string, string>> = { en, fr };

// Plain "key" with { count } picks "key_one" or "key_other" when they exist.
export const translateStudio = (language: StudioLanguage, key: StudioKey, vars?: StudioVars): string => {
  const dictionary = studioDictionaries[language];
  let template = dictionary[key] ?? studioDictionaries.en[key] ?? key;
  if (vars && typeof vars.count === 'number') {
    const pluralKey = `${key}_${vars.count === 1 ? 'one' : 'other'}`;
    template = dictionary[pluralKey] ?? studioDictionaries.en[pluralKey] ?? template;
  }
  return template.replace(/\{(\w+)\}/g, (_match, name: string) => String(vars?.[name] ?? ''));
};

export const detectStudioLanguage = (): StudioLanguage => {
  const browserLanguage = (globalThis as any).navigator?.language;
  return typeof browserLanguage === 'string' && browserLanguage.toLowerCase().startsWith('fr') ? 'fr' : 'en';
};

const LANGUAGE_KEY = '@ellie_studio_language_v1';

type StudioTextContextValue = {
  language: StudioLanguage;
  setLanguage: (language: StudioLanguage) => void;
  t: (key: StudioKey, vars?: StudioVars) => string;
};

const StudioTextContext = createContext<StudioTextContextValue>({
  language: 'en',
  setLanguage: () => {},
  t: (key, vars) => translateStudio('en', key, vars),
});

export function StudioTextProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<StudioLanguage>(detectStudioLanguage);

  // A teacher's own choice wins over the browser's language, and is remembered.
  useEffect(() => {
    AsyncStorage.getItem(LANGUAGE_KEY)
      .then((stored) => {
        if (stored === 'en' || stored === 'fr') setLanguageState(stored);
      })
      .catch(() => {});
  }, []);

  const setLanguage = useCallback((next: StudioLanguage) => {
    setLanguageState(next);
    AsyncStorage.setItem(LANGUAGE_KEY, next).catch(() => {});
  }, []);

  const value = useMemo<StudioTextContextValue>(
    () => ({ language, setLanguage, t: (key, vars) => translateStudio(language, key, vars) }),
    [language, setLanguage]
  );

  return createElement(StudioTextContext.Provider, { value }, children);
}

export const useStudioText = () => useContext(StudioTextContext);

// Mentions légales and privacy notice shown in Settings > Legal.
// Written in French, in short sentences: the readers are 11 to 15 year olds and their parents.

// Where students and parents write for anything about their data.
export const LEGAL_CONTACT = 'M. Faivre, Collège Jean-Jacques Rousseau, Voujeaucourt';
export const LEGAL_UPDATED_ON = '16 décembre 2026';

export type LegalSection = { title: string; lines: string[]; summary?: boolean };

export const LEGAL_NOTICE: LegalSection[] = [
  {
    title: 'En bref',
    summary: true,
    lines: [
      'Ellie est gratuite. Pas de publicité, pas de traceur.',
      'Sans compte, rien ne quitte ton téléphone, sauf si tu joues une battle en invité.',
      'Avec un compte, Ellie garde ton pseudo, ton avatar, tes XP et ta progression. Jamais ton e-mail ni ton vrai nom.',
      'Tu peux supprimer ton compte quand tu veux, dans l’écran Compte.',
      `Une question ? ${LEGAL_CONTACT}.`,
    ],
  },
  {
    title: 'Ce qu’Ellie garde',
    lines: [
      'Sans compte : rien. Ta progression reste sur ton appareil. Si l’application plante, un rapport d’erreur part, sans ton nom ni ton compte.',
      'En invité dans une battle : un nom et un avatar tirés au hasard, ton résultat, et un code au hasard gardé sur ton téléphone pour te reconnaître pendant la battle. Tout est effacé peu après la battle, au plus tard la nuit suivante.',
      'Avec un compte : ton identifiant, ton mot de passe (chiffré, personne ne peut le lire), ton nom affiché, ton avatar, tes XP, ta progression, ton code de classe et tes résultats de battle.',
      'M. Faivre garde une copie de sauvegarde des comptes pendant deux mois au plus. Un compte supprimé disparaît aussi des sauvegardes après ce délai.',
      'Ne mets pas ton nom complet dans ton nom affiché.',
      'Si tu as moins de 15 ans, demande l’accord d’un parent avant de créer un compte.',
    ],
  },
  {
    title: 'Qui le voit',
    lines: [
      'Les autres élèves voient ton nom affiché, ton avatar et tes XP, dans le classement et les battles.',
      'M. Faivre voit les comptes pour faire respecter les règles, par exemple changer un nom inapproprié.',
      'Personne d’autre. Rien n’est vendu ni partagé.',
    ],
  },
  {
    title: 'Tes droits',
    lines: [
      'Tu peux voir, corriger ou effacer tes données. Ton nom et ton compte se changent ou se suppriment directement dans l’écran Compte.',
      `Pour le reste, écris à ${LEGAL_CONTACT}. Si la réponse ne te convient pas, tu peux contacter la CNIL : www.cnil.fr.`,
    ],
  },
  {
    title: 'Informations légales',
    lines: [
      'Éditeur et directeur de la publication : M. Faivre, professeur d’anglais au Collège Jean-Jacques Rousseau de Voujeaucourt. Ellie est un projet personnel.',
      'Comptes : Supabase Pte. Ltd., 65 Chulia Street #38-02/03, OCBC Centre, Singapour 049513. Serveurs à Francfort, dans l’Union européenne.',
      'Version web : GitHub, Inc., 88 Colin P. Kelly Jr. St., San Francisco, CA 94107, États-Unis. Mises à jour : 650 Industries, Inc. (Expo), 624 University Ave FL1, Palo Alto, CA 94301, États-Unis. En téléchargeant une mise à jour, ton adresse IP passe par eux ; ils adhèrent au Data Privacy Framework UE–États-Unis.',
      'Les leçons, images et le design d’Ellie appartiennent à M. Faivre. Icônes : Flaticon. Les bibliothèques et polices gardent leurs licences, listées ci-dessous.',
    ],
  },
];

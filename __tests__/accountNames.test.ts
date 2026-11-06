import { createSupabaseAccount, updateSupabaseDisplayName } from '../features/account/accountStorage';
import { looksLikeEmail } from '../features/shared/looksLikeEmail';

describe('looksLikeEmail', () => {
  it.each(['jean@gmail.com', 'elenajeanney26gmail.com', 'lea@orange.fr', 'sam.hotmail', 'Paul.Laposte', 'marie.fr', 'a@b'])('catches %s', (value) => {
    expect(looksLikeEmail(value)).toBe(true);
  });

  it.each(['alex', 'valentin.d.2', 'Maël', 'giuliann.bruhl', 'frank', 'chloe_comet', 'Biscotte', 'organ'])('lets %s through', (value) => {
    expect(looksLikeEmail(value)).toBe(false);
  });
});

describe('refusing an e-mail address as a name', () => {
  it('stops a new account whose username is an e-mail address, before anything is sent', async () => {
    await expect(createSupabaseAccount('jean.dupont@gmail.com', 'secret1', 0)).rejects.toThrow(/adresse e-mail comme nom d’utilisateur/);
    await expect(createSupabaseAccount('jeandupont@orange.fr', 'secret1', 0)).rejects.toThrow(/email address as a username/);
  });

  it('stops a rename to an e-mail address', async () => {
    const session = { token: 't', user: { id: 'u', username: 'u', displayName: 'u', xp: 0 } };
    await expect(updateSupabaseDisplayName(session, 'jean@gmail.com')).rejects.toThrow(/adresse e-mail comme nom/);
  });
});

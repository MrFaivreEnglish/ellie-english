import { useState, type ReactNode } from 'react';
import { Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Text from './StudioFontText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from './studioTokens';
import { useStudioText, type StudioLanguage } from './studioText';
import { Button, Segmented } from './StudioUI';

// The frame around every Studio page: the header (logo, search, language, theme, account), the side menu and the
// bar at the bottom that says what students can see and what to do about it.

export type NavItem = { id: string; label: string; hint: string; icon: string };

// ---- Header ---------------------------------------------------------------------------------------

// `compact`: on the narrowest phones only the name, so the header's controls fit on one line.
export function Logo({ compact = false }: { compact?: boolean }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  return (
    <View style={s.logo} accessibilityLabel={`Ellie ${t('studio')}`}>
      <Text style={[s.logoMark, { color: colors.primary }]}>Ellie</Text>
      {!compact && <Text style={[s.logoSub, { color: colors.muted }]}>{t('studio')}</Text>}
    </View>
  );
}

export function LanguageSegmented({ dense = false }: { dense?: boolean }) {
  const { language, setLanguage, t } = useStudioText();
  return (
    <Segmented<StudioLanguage>
      label={t('languageLabel')}
      dense={dense}
      value={language}
      onChange={setLanguage}
      options={[
        { id: 'en', label: 'EN', ariaLabel: 'English' },
        { id: 'fr', label: 'FR', ariaLabel: 'Français' },
      ]}
    />
  );
}

export function ThemeButton() {
  const { colors, isDarkMode, toggleTheme } = useTheme();
  const { t } = useStudioText();
  return (
    <Pressable
      onPress={toggleTheme}
      accessibilityRole="button"
      accessibilityLabel={isDarkMode ? t('themeToLight') : t('themeToDark')}
      style={[s.iconButton, { borderColor: colors.border, backgroundColor: colors.card }]}
    >
      <MaterialIcons name={isDarkMode ? 'light-mode' : 'dark-mode'} size={20} color={colors.secondaryText} />
    </Pressable>
  );
}

// The account button (initial, name, arrow) and the little menu it opens, which holds Sign out.
export function AccountMenu({ username, onSignOut, showName }: { username?: string; onSignOut: () => void; showName: boolean }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const [open, setOpen] = useState(false);
  const initial = (username ?? '?').trim().charAt(0).toUpperCase() || '?';

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={username ? `${t('accountMenu')}: ${username}` : t('accountMenu')}
        accessibilityState={{ expanded: open }}
        style={[s.account, { borderColor: colors.border, backgroundColor: colors.card }]}
      >
        <View style={[s.avatar, { backgroundColor: colors.primarySoft }]}>
          <Text style={[s.avatarText, { color: colors.link }]}>{initial}</Text>
        </View>
        {showName && !!username && <Text style={[s.accountName, { color: colors.text }]} numberOfLines={1}>{username}</Text>}
        <MaterialIcons name="expand-more" size={20} color={colors.secondaryText} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={s.menuBackdrop} onPress={() => setOpen(false)} accessibilityLabel={t('close')}>
          <View style={[s.menu, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {!!username && (
              <View style={[s.menuHead, { borderBottomColor: colors.divider }]}>
                <Text style={[s.menuName, { color: colors.text }]} numberOfLines={1}>{username}</Text>
              </View>
            )}
            <Pressable
              onPress={() => {
                setOpen(false);
                onSignOut();
              }}
              accessibilityRole="button"
              accessibilityLabel={username ? t('signOutAs', { username }) : t('signOut')}
              style={s.menuItem}
            >
              <MaterialIcons name="logout" size={20} color={colors.secondaryText} />
              <Text style={[s.menuText, { color: colors.text }]}>{t('signOut')}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

// ---- Side menu ------------------------------------------------------------------------------------

// A link that opens in a new tab: a real link on the web, a button that opens the address elsewhere.
export function ExternalLink({ url, label, children }: { url: string; label: string; children: ReactNode }) {
  if (Platform.OS === 'web') {
    const linkProps = { href: url, hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' } } as object;
    return (
      <View accessibilityRole="link" accessibilityLabel={label} {...linkProps} style={s.externalLink}>
        {children}
      </View>
    );
  }
  return (
    <Pressable onPress={() => void Linking.openURL(url)} accessibilityRole="link" accessibilityLabel={label} style={s.externalLink}>
      {children}
    </Pressable>
  );
}

export function Sidebar({
  items,
  active,
  onSelect,
  studentUrl,
  compact,
  classInfo,
}: {
  items: NavItem[];
  active: string;
  onSelect: (id: string) => void;
  studentUrl: string;
  // Below the wide layout the menu sits above the page as one row of pills.
  compact: boolean;
  classInfo?: { name: string; code: string };
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();

  const current = (selected: boolean) => ({ 'aria-current': selected ? 'page' : undefined }) as object;

  if (compact) {
    return (
      <View role="navigation" accessibilityLabel={t('studio')} style={s.strapWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.strap}>
          {items.map((item) => {
            const selected = item.id === active;
            return (
              <Pressable
                key={item.id}
                onPress={() => onSelect(item.id)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                {...current(selected)}
                style={[s.pill, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primarySoft : colors.card }]}
              >
                <View style={[s.pillIcon, { backgroundColor: selected ? colors.primary : colors.surface }]}>
                  <MaterialIcons name={item.icon as any} size={18} color={selected ? '#FFFFFF' : colors.secondaryText} />
                </View>
                <Text style={[s.pillText, { color: colors.text }]}>{item.label}</Text>
              </Pressable>
            );
          })}
          <ExternalLink url={studentUrl} label={t('openAsStudent')}>
            <View style={[s.pill, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <MaterialIcons name="open-in-new" size={18} color={colors.link} />
              <Text style={[s.pillText, { color: colors.link }]}>{t('openAsStudent')}</Text>
            </View>
          </ExternalLink>
        </ScrollView>
      </View>
    );
  }

  return (
    <View role="navigation" accessibilityLabel={t('studio')} style={s.sidebar}>
      {!!classInfo && (
        <View style={[s.classCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[s.className, { color: colors.text }]} numberOfLines={1}>{classInfo.name}</Text>
          <View style={[s.codePill, { backgroundColor: colors.divider }]}>
            <Text style={[s.codeText, { color: colors.secondaryText }]}>{classInfo.code}</Text>
          </View>
        </View>
      )}
      {items.map((item) => {
        const selected = item.id === active;
        return (
          <Pressable
            key={item.id}
            onPress={() => onSelect(item.id)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            {...current(selected)}
            style={[s.navItem, { backgroundColor: selected ? colors.primarySoft : 'transparent' }]}
          >
            <View style={[s.navIcon, { backgroundColor: selected ? colors.primary : colors.surface, borderColor: selected ? colors.primary : colors.border }]}>
              <MaterialIcons name={item.icon as any} size={20} color={selected ? '#FFFFFF' : colors.secondaryText} />
            </View>
            <View style={s.navText}>
              <Text style={[s.navLabel, { color: colors.text }]}>{item.label}</Text>
              <Text style={[s.navHint, { color: colors.muted }]}>{item.hint}</Text>
            </View>
          </Pressable>
        );
      })}
      <View style={[s.navDivider, { backgroundColor: colors.divider }]} />
      <ExternalLink url={studentUrl} label={t('openAsStudent')}>
        <View style={s.navLink}>
          <MaterialIcons name="open-in-new" size={20} color={colors.link} />
          <Text style={[s.navLinkText, { color: colors.link }]}>{t('openAsStudent')}</Text>
        </View>
      </ExternalLink>
    </View>
  );
}

// ---- Bottom bar -----------------------------------------------------------------------------------

export type PublishBarProps = {
  // Nothing to publish; there are changes to publish; or an editor holds a draft that is not saved yet.
  state: 'published' | 'unpublished' | 'draft';
  // The lines under the status: what changed, and whether it is kept in this browser.
  detail: string;
  busy: boolean;
  phone: boolean;
  bottomInset: number;
  // Draft: whether it can be saved, and if not, why.
  canSave: boolean;
  blockedReason: string;
  onPublish: () => void;
  onDiscard: () => void;
  onSaveDraft: () => void;
  onSaveAndPublish: () => void;
};

export function PublishBar(props: PublishBarProps) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const { state, detail, busy, phone, bottomInset, canSave, blockedReason } = props;

  const dot = state === 'published' ? colors.success : colors.warning;
  const title = state === 'published' ? t('pbPublished') : state === 'unpublished' ? t('pbUnpublished') : t('pbDraft');
  const body = state === 'published' ? t('pbPublishedBody') : state === 'draft' && !canSave && blockedReason ? blockedReason : detail;

  return (
    <View style={[s.bar, phone && s.barPhone, { backgroundColor: colors.card, borderTopColor: colors.border, paddingBottom: bottomInset + (phone ? 8 : 12) }]}>
      <View style={[s.barInner, phone && s.barInnerPhone]}>
        <View style={s.barStatus} accessibilityLiveRegion="polite">
          <View style={[s.dot, { backgroundColor: dot }]} />
          <View style={s.barText}>
            <Text style={[s.barTitle, { color: colors.text }]}>{title}</Text>
            {!!body && <Text style={[s.barBody, { color: state === 'draft' && !canSave && blockedReason ? colors.warnText : colors.secondaryText }]}>{body}</Text>}
          </View>
        </View>

        {state === 'published' && (
          <View style={s.upToDate}>
            <MaterialIcons name="check" size={18} color={colors.successText} />
            <Text style={[s.upToDateText, { color: colors.successText }]}>{t('pbUpToDate')}</Text>
          </View>
        )}
        {state === 'unpublished' && <Button label={busy ? t('publishing') : t('publish')} onPress={props.onPublish} disabled={busy} />}
        {state === 'draft' && (
          <View style={s.draftButtons}>
            <Button label={t('pbDiscard')} onPress={props.onDiscard} variant="ghost" disabled={busy} small />
            <Button label={t('pbSaveDraft')} onPress={props.onSaveDraft} variant="outline" disabled={busy || !canSave} small />
            <Button label={busy ? t('publishing') : t('pbSaveAndPublish')} onPress={props.onSaveAndPublish} disabled={busy || !canSave} small />
          </View>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  logo: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  logoMark: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  logoSub: { fontSize: 15, fontWeight: '700' },
  iconButton: { width: 44, height: 44, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  account: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderRadius: 12, borderWidth: 1.5, paddingLeft: 6, paddingRight: 8 },
  avatar: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 14, fontWeight: '800' },
  accountName: { fontSize: 14, fontWeight: '700', maxWidth: 160 },
  menuBackdrop: { flex: 1, alignItems: 'flex-end', paddingTop: 68, paddingRight: 16, backgroundColor: 'rgba(15,23,42,0.18)' },
  menu: { minWidth: 220, borderWidth: 1, borderRadius: 14, overflow: 'hidden', ...(Platform.OS === 'web' ? ({ boxShadow: '0 12px 32px rgba(15,23,42,0.22)' } as object) : { elevation: 8 }) },
  menuHead: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1 },
  menuName: { fontSize: 15, fontWeight: '800' },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 16 },
  menuText: { fontSize: 15, fontWeight: '700' },

  externalLink: { alignSelf: 'stretch' },
  sidebar: { width: 240, gap: 4 },
  classCard: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 6, marginBottom: 8 },
  className: { fontSize: 15, fontWeight: '800' },
  codePill: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  codeText: { fontSize: 13, fontWeight: '800', letterSpacing: 1 },
  navItem: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8 },
  navIcon: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  navText: { flex: 1, minWidth: 0 },
  navLabel: { fontSize: 15, fontWeight: '700' },
  navHint: { fontSize: 13, marginTop: 1 },
  navDivider: { height: 1, marginVertical: 10, marginHorizontal: 10 },
  navLink: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 10 },
  navLinkText: { fontSize: 15, fontWeight: '700', flexShrink: 1 },

  strapWrap: { marginHorizontal: -16 },
  strap: { gap: 8, paddingHorizontal: 16, alignItems: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderRadius: 999, paddingLeft: 6, paddingRight: 14, height: 44 },
  pillIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  pillText: { fontSize: 14, fontWeight: '700' },

  bar: { borderTopWidth: 1, paddingTop: 12, paddingHorizontal: 32, ...(Platform.OS === 'web' ? ({ boxShadow: '0 -4px 18px rgba(15,23,42,0.08)' } as object) : {}) },
  barPhone: { paddingTop: 8, paddingHorizontal: 12 },
  barInner: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, width: '100%' },
  barInnerPhone: { gap: 8 },
  barStatus: { flex: 1, minWidth: 220, flexDirection: 'row', alignItems: 'center', gap: 12 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  barText: { flexShrink: 1, gap: 1 },
  barTitle: { fontSize: 16, fontWeight: '800' },
  barBody: { fontSize: 14, lineHeight: 19 },
  upToDate: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  upToDateText: { fontSize: 15, fontWeight: '800' },
  draftButtons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
});

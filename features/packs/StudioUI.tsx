import type { ReactNode } from 'react';
import { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import Text from './StudioFontText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from './studioTokens';
import { STUDIO_FONT } from './studioFonts';

// The pieces every Studio screen is built from, so buttons, pills and rows look and behave the same everywhere.
// Each is a real control to assistive technology: buttons are buttons, a segmented control is a radio group, an
// accordion row says whether it is open.

type Variant = 'primary' | 'outline' | 'ghost';

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  small = false,
  accessibilityLabel,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: string;
  disabled?: boolean;
  small?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const textColor = variant === 'primary' ? '#FFFFFF' : variant === 'outline' ? colors.link : colors.secondaryText;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      style={[
        ui.button,
        small && ui.buttonSmall,
        variant === 'primary' && { backgroundColor: colors.primary },
        variant === 'outline' && { backgroundColor: colors.card, borderColor: colors.primary, borderWidth: 1.5 },
        disabled && ui.disabled,
        style,
      ]}
    >
      {!!icon && <MaterialIcons name={icon as any} size={small ? 18 : 20} color={textColor} />}
      <Text style={[ui.buttonText, small && { fontSize: 14 }, { color: textColor }]}>{label}</Text>
    </Pressable>
  );
}

// A button with only an icon: it always has a name for screen readers.
export function IconButton({ icon, label, onPress, disabled = false, selected = false }: { icon: string; label: string; onPress: () => void; disabled?: boolean; selected?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      style={[ui.iconButton, { borderColor: selected ? colors.primary : colors.border, backgroundColor: colors.card }, disabled && ui.disabled]}
    >
      <MaterialIcons name={icon as any} size={20} color={colors.secondaryText} />
    </Pressable>
  );
}

// A count or a short status: "12", "5 words · 2 groups".
export function Pill({ text, tone = 'neutral' }: { text: string; tone?: 'neutral' | 'primary' | 'success' | 'warning' }) {
  const { colors } = useTheme();
  const background = tone === 'primary' ? colors.primarySoft : tone === 'success' ? colors.successSoft : tone === 'warning' ? colors.warningSoft : colors.divider;
  const color = tone === 'primary' ? colors.link : tone === 'success' ? colors.successText : tone === 'warning' ? colors.warnText : colors.secondaryText;
  return (
    <View style={[ui.pill, { backgroundColor: background }]}>
      <Text style={[ui.pillText, { color }]}>{text}</Text>
    </View>
  );
}

// "By category | A–Z": one choice out of a few, as a radio group.
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  dense = false,
}: {
  label: string;
  options: Array<{ id: T; label: string; ariaLabel?: string }>;
  value: T;
  onChange: (next: T) => void;
  // Less room around each choice, for a narrow header.
  dense?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[ui.segmented, { backgroundColor: colors.divider }]}>
      {options.map((option) => {
        const selected = option.id === value;
        return (
          <Pressable
            key={option.id}
            onPress={() => onChange(option.id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={option.ariaLabel ?? option.label}
            style={[ui.segment, dense && ui.segmentDense, selected && { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Text style={[ui.segmentText, { color: selected ? colors.text : colors.secondaryText }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// A choice among a few, shown as chips (the class a chapter is for). Chosen = filled blue.
export function ChoiceChip({ label, selected, onPress, dashed = false, icon }: { label: string; selected: boolean; onPress: () => void; dashed?: boolean; icon?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      style={[
        ui.chip,
        { borderColor: selected ? colors.primary : colors.inputBorder, backgroundColor: selected ? colors.primary : colors.card },
        dashed && !selected && { borderStyle: 'dashed' },
      ]}
    >
      {!!icon && <MaterialIcons name={icon as any} size={16} color={selected ? '#FFFFFF' : colors.link} />}
      <Text style={[ui.chipText, { color: selected ? '#FFFFFF' : dashed ? colors.link : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

// The field that filters a list or finds something: a magnifier, the text, and a way to clear it.
export function SearchField({ value, onChangeText, placeholder, label, clearLabel }: { value: string; onChangeText: (text: string) => void; placeholder: string; label: string; clearLabel: string }) {
  const { colors } = useTheme();
  return (
    <View style={[ui.searchField, { borderColor: colors.inputBorder, backgroundColor: colors.card }]}>
      <MaterialIcons name="search" size={20} color={colors.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        accessibilityLabel={label}
        style={[ui.searchInput, { color: colors.text }]}
      />
      {!!value && (
        <Pressable onPress={() => onChangeText('')} accessibilityRole="button" accessibilityLabel={clearLabel} style={ui.clear}>
          <MaterialIcons name="close" size={18} color={colors.secondaryText} />
        </Pressable>
      )}
    </View>
  );
}

// "← All grammar lessons": the way back out of an editor.
export function BackLink({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={ui.backLink}>
      <MaterialIcons name="arrow-back" size={18} color={colors.link} />
      <Text style={[ui.backText, { color: colors.link }]}>{label}</Text>
    </Pressable>
  );
}

// The page's title (the page's one h1), what it is for, and its main action.
export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  const { colors } = useTheme();
  const headerProps = { accessibilityRole: 'header', 'aria-level': 1 } as object;
  return (
    <View style={ui.pageHeader}>
      <View style={ui.pageHeaderText}>
        <Text {...headerProps} style={[ui.pageTitle, { color: colors.text }]}>{title}</Text>
        {!!description && <Text style={[ui.pageDescription, { color: colors.secondaryText }]}>{description}</Text>}
      </View>
      {action}
    </View>
  );
}

// A section of a page ("Your lessons") with its count; an h2.
export function SectionTitle({ title, count, right }: { title: string; count?: number; right?: ReactNode }) {
  const { colors } = useTheme();
  const headerProps = { accessibilityRole: 'header', 'aria-level': 2 } as object;
  return (
    <View style={ui.sectionTitleRow}>
      <View style={ui.sectionTitleLeft}>
        <Text {...headerProps} style={[ui.sectionTitle, { color: colors.text }]}>{title}</Text>
        {count !== undefined && <Pill text={String(count)} />}
      </View>
      {right}
    </View>
  );
}

// One line with an info icon: a note that is not an error.
export function InfoNote({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <View style={ui.infoNote}>
      <MaterialIcons name="info-outline" size={18} color={colors.muted} />
      <Text style={[ui.infoText, { color: colors.muted }]}>{text}</Text>
    </View>
  );
}

// A warning that is not an error: the teacher can still carry on.
export function WarningBox({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View role="status" accessibilityLiveRegion="polite" style={[ui.warning, { backgroundColor: colors.warningSoft, borderColor: colors.warnBorder }]}>
      <MaterialIcons name="warning-amber" size={18} color={colors.warnText} />
      <View style={{ flex: 1, gap: 4 }}>{children}</View>
    </View>
  );
}

export function WarningLine({ text }: { text: string }) {
  const { colors } = useTheme();
  return <Text style={[ui.warningText, { color: colors.warnText }]}>{text}</Text>;
}

// Nothing here yet: what this is, why to start, and the first step.
export function EmptyState({ icon, title, body, actionLabel, onAction }: { icon: string; title: string; body: string; actionLabel: string; onAction: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={[ui.empty, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[ui.emptyIcon, { backgroundColor: colors.primarySoft }]}>
        <MaterialIcons name={icon as any} size={28} color={colors.link} />
      </View>
      <Text style={[ui.emptyTitle, { color: colors.text }]}>{title}</Text>
      <Text style={[ui.emptyBody, { color: colors.secondaryText }]}>{body}</Text>
      <Button label={actionLabel} onPress={onAction} variant="outline" />
    </View>
  );
}

// One category in a list: its name, a one-line peek at what is inside, how many, and an arrow.
export function AccordionRow({
  title,
  preview,
  countLabel,
  open,
  onToggle,
  children,
  last = false,
}: {
  title: string;
  preview: string;
  countLabel: string;
  open: boolean;
  onToggle: () => void;
  children?: ReactNode;
  last?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[!last && { borderBottomWidth: 1, borderBottomColor: colors.divider }]}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}, ${countLabel}`}
        style={ui.accordionHeader}
      >
        <View style={ui.accordionText}>
          <Text style={[ui.accordionTitle, { color: colors.text }]} numberOfLines={1}>{title}</Text>
          {!open && !!preview && <Text style={[ui.accordionPreview, { color: colors.muted }]} numberOfLines={1}>{preview}</Text>}
        </View>
        <Text style={[ui.accordionCount, { color: colors.secondaryText }]}>{countLabel}</Text>
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={24} color={colors.secondaryText} />
      </Pressable>
      {open && <View style={[ui.accordionBody, { backgroundColor: colors.surface }]}>{children}</View>}
    </View>
  );
}

// Pick one of a few options from a list that opens over the page ("Chapter (optional)", "Category").
export type SelectOption = { id: string; label: string; disabled?: boolean };

export function SelectField({
  label,
  value,
  options,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (id: string) => void;
  placeholder: string;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const chosen = options.find((option) => option.id === value);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="combobox"
        accessibilityLabel={label}
        accessibilityState={{ expanded: open }}
        accessibilityValue={{ text: chosen?.label ?? placeholder }}
        style={[ui.select, { borderColor: colors.inputBorder, backgroundColor: colors.card }]}
      >
        <Text style={[ui.selectText, { color: chosen ? colors.text : colors.muted }]} numberOfLines={1}>{chosen?.label ?? placeholder}</Text>
        <MaterialIcons name="expand-more" size={22} color={colors.secondaryText} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={ui.selectBackdrop} onPress={() => setOpen(false)} accessibilityLabel={label}>
          <View style={[ui.selectSheet, { backgroundColor: colors.card, borderColor: colors.border }]} accessibilityRole="radiogroup" accessibilityLabel={label}>
            <ScrollView>
              {options.map((option) => {
                const selected = option.id === value;
                return (
                  <Pressable
                    key={option.id}
                    disabled={option.disabled}
                    onPress={() => {
                      onChange(option.id);
                      setOpen(false);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected, disabled: option.disabled }}
                    accessibilityLabel={option.label}
                    style={[ui.selectOption, { backgroundColor: selected ? colors.primarySoft : 'transparent', borderBottomColor: colors.divider }, option.disabled && ui.disabled]}
                  >
                    <Text style={[ui.selectOptionText, { color: colors.text }]} numberOfLines={2}>{option.label}</Text>
                    {selected && <MaterialIcons name="check" size={20} color={colors.link} />}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

// A card: the white panel every group of fields or rows sits on.
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <View style={[ui.card, { backgroundColor: colors.card, borderColor: colors.border }, style]}>{children}</View>;
}

// A field's name, tied to the field for screen readers.
export function FieldLabel({ text, required = false }: { text: string; required?: boolean }) {
  const { colors } = useTheme();
  return (
    <Text style={[ui.fieldLabel, { color: colors.text }]}>
      {text}
      {required ? ' *' : ''}
    </Text>
  );
}

export function HelpText({ text }: { text: string }) {
  const { colors } = useTheme();
  return <Text style={[ui.help, { color: colors.muted }]}>{text}</Text>;
}

// Help text with a little emphasis: **bold** and `code` in the text become bold and monospace.
export function RichHelp({ text }: { text: string }) {
  const { colors } = useTheme();
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return (
    <Text style={[ui.help, { color: colors.muted }]}>
      {parts.map((part, index) =>
        part.startsWith('**') ? (
          <Text key={index} style={{ fontWeight: '800', color: colors.text }}>{part.slice(2, -2)}</Text>
        ) : part.startsWith('`') ? (
          <Text key={index} style={[ui.mono, { backgroundColor: colors.divider, color: colors.text }]}>{part.slice(1, -1)}</Text>
        ) : (
          part
        )
      )}
    </Text>
  );
}

export const ui = StyleSheet.create({
  button: { minHeight: 46, borderRadius: 12, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1.5, borderColor: 'transparent' },
  buttonSmall: { minHeight: 44, paddingHorizontal: 14 },
  buttonText: { fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.45 },
  iconButton: { width: 44, height: 44, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' },
  pillText: { fontSize: 13, fontWeight: '800' },
  segmented: { flexDirection: 'row', borderRadius: 12, padding: 3, gap: 2, alignSelf: 'flex-start' },
  segment: { minHeight: 44, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  segmentDense: { paddingHorizontal: 10 },
  segmentText: { fontSize: 14, fontWeight: '700' },
  chip: { minHeight: 44, borderRadius: 999, borderWidth: 1.5, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipText: { fontSize: 14, fontWeight: '700' },
  searchField: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderRadius: 12, paddingLeft: 12, paddingRight: 4, minHeight: 46, flexGrow: 1, flexShrink: 1, flexBasis: 220 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 15, minHeight: 44, fontFamily: STUDIO_FONT, fontWeight: '600' },
  clear: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start' },
  backText: { fontSize: 15, fontWeight: '700' },
  pageHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' },
  pageHeaderText: { flex: 1, flexBasis: 280, gap: 6 },
  pageTitle: { fontSize: 36, fontWeight: '800', letterSpacing: -0.6 },
  pageDescription: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  sectionTitleLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  sectionTitle: { fontSize: 20, fontWeight: '800' },
  infoNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  infoText: { flex: 1, fontSize: 14, lineHeight: 20 },
  warning: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderWidth: 1, borderRadius: 12, padding: 12 },
  warningText: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  empty: { borderWidth: 1, borderRadius: 16, padding: 28, alignItems: 'center', gap: 10 },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 18, fontWeight: '800', textAlign: 'center' },
  emptyBody: { fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 480 },
  accordionHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 10 },
  accordionText: { flex: 1, minWidth: 0, gap: 2 },
  accordionTitle: { fontSize: 16, fontWeight: '800' },
  accordionPreview: { fontSize: 13 },
  accordionCount: { fontSize: 14, fontWeight: '600' },
  accordionBody: { paddingHorizontal: 12, paddingVertical: 6 },
  card: { borderWidth: 1, borderRadius: 16, padding: 20, gap: 14 },
  select: { minHeight: 46, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  selectText: { flex: 1, fontSize: 15, fontWeight: '600' },
  selectBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16, backgroundColor: 'rgba(15,23,42,0.4)' },
  selectSheet: { width: '100%', maxWidth: 420, maxHeight: '70%', borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  selectOption: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 16, borderBottomWidth: 1 },
  selectOptionText: { flex: 1, fontSize: 15, fontWeight: '700' },
  fieldLabel: { fontSize: 15, fontWeight: '800' },
  help: { fontSize: 14, lineHeight: 20 },
  mono: { fontFamily: Platform.select({ web: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', default: 'monospace' }), fontSize: 13 },
});

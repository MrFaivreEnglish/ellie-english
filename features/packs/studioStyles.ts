import { Platform, StyleSheet } from 'react-native';

// A soft lift on the web; the phone app keeps flat cards.
const softShadow = Platform.OS === 'web' ? ({ boxShadow: '0 1px 2px rgba(15,23,42,0.06), 0 6px 18px rgba(15,23,42,0.05)' } as object) : {};
const upShadow = Platform.OS === 'web' ? ({ boxShadow: '0 -4px 18px rgba(15,23,42,0.08)' } as object) : {};

export const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { width: '100%', maxWidth: 1400, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorCard: { margin: 16, alignSelf: 'center', width: '100%', maxWidth: 560 },
  errorScroll: { paddingBottom: 24 },

  // Top bar
  topBar: { borderBottomWidth: 1, paddingBottom: 10, paddingHorizontal: 16, ...softShadow },
  topBarRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', maxWidth: '100%' },
  brand: { fontSize: 24, fontWeight: '800' },
  brandSub: { fontSize: 14, fontWeight: '600' },
  topName: { fontSize: 14, fontWeight: '700' },
  topLink: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  codePill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  codePillText: { fontSize: 13, fontWeight: '700', letterSpacing: 1 },
  langSwitch: { flexDirection: 'row', borderWidth: 1.5, borderRadius: 999, overflow: 'hidden' },
  langButton: { paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' },

  // Layout
  layout: { gap: 20 },
  layoutWide: { flexDirection: 'row', alignItems: 'flex-start' },
  nav: { gap: 6, flexDirection: 'row', flexWrap: 'wrap' },
  navWide: { flexDirection: 'column', flexWrap: 'nowrap', width: 250 },
  navItem: { borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12 },
  navIcon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  navText: { flex: 1, minWidth: 0 },
  navItemWide: { width: '100%' },
  navItemNarrow: { flexGrow: 1, flexBasis: 150 },
  navLabel: { fontSize: 15, fontWeight: '700' },
  navHint: { fontSize: 13, marginTop: 2 },
  main: { flex: 1, minWidth: 0, gap: 16 },

  // Text
  pageTitle: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  sectionTitle: { fontSize: 22, fontWeight: '800' },
  sectionHeader: { gap: 4 },
  pageHeader: { gap: 14 },
  pageHeading: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pageIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: 14, gap: 4, alignSelf: 'flex-start', flexWrap: 'wrap' },
  tab: { paddingHorizontal: 18, minHeight: 40, borderRadius: 11, justifyContent: 'center' },
  tabText: { fontSize: 14, fontWeight: '700' },
  statTiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  statTile: { flexGrow: 1, flexBasis: 150, borderWidth: 1, borderRadius: 14, padding: 14, gap: 2 },
  statNumber: { fontSize: 32, fontWeight: '800' },
  sectionSubtitle: { fontSize: 15, lineHeight: 22 },
  cardTitle: { fontSize: 17, fontWeight: '800', marginBottom: 2 },
  body: { fontSize: 14, lineHeight: 20 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 2 },
  code: { fontSize: 40, fontWeight: '800', letterSpacing: 4 },
  linkText: { fontSize: 15, fontWeight: '700' },
  divider: { height: 1, marginVertical: 10 },

  // Cards and inputs
  card: { borderWidth: 1, borderRadius: 16, padding: 18, gap: 12, ...softShadow },
  input: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, minHeight: 44 },
  nameInput: { fontSize: 18, fontWeight: '700', minHeight: 50 },
  multiline: { minHeight: 160, textAlignVertical: 'top' },
  shortMultiline: { minHeight: 80, textAlignVertical: 'top' },
  search: { flexGrow: 1, flexBasis: 240, minWidth: 200 },

  // Buttons
  button: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(15,23,42,0.1)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonAuto: { alignSelf: 'flex-start' },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.45 },
  smallButton: { minHeight: 40, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center' },
  iconButton: { width: 40, height: 40, borderWidth: 1.5, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  chipText: { fontSize: 14, fontWeight: '700' },
  buttonRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },

  // Messages
  banner: { borderWidth: 1.5, borderRadius: 12, padding: 14, gap: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  bannerText: { flex: 1, minWidth: 220, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  reviewRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },

  // Steps
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderRadius: 12, padding: 14, minHeight: 44 },
  stepBadge: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stepBadgeText: { fontSize: 15, fontWeight: '800' },
  stepTitle: { fontSize: 16, fontWeight: '700' },
  ruleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, minHeight: 32 },

  // Share
  qr: { width: 170, height: 170, borderRadius: 8 },
  shareRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' },
  shareText: { flex: 1, minWidth: 240, gap: 8 },
  statBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 64 },
  statBar: { flex: 1, borderTopLeftRadius: 4, borderTopRightRadius: 4, minHeight: 2 },

  // Library
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  segment: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  segmentButton: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  categoryBlock: { gap: 10 },
  categoryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  categoryTitleButton: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, flexShrink: 1 },
  categoryTitle: { fontSize: 20, fontWeight: '800' },
  countPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  countPillText: { fontSize: 12, fontWeight: '800' },
  lessonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // Compact cards: a small picture, the title, the word count. The description is in the preview.
  lessonCard: { flexGrow: 1, flexBasis: 150, minWidth: 140, maxWidth: 200, borderRadius: 12, overflow: 'hidden' },
  lessonThumb: { height: 80, alignItems: 'center', justifyContent: 'center' },
  lessonBadge: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  lessonBody: { paddingHorizontal: 10, paddingTop: 8, paddingBottom: 4, gap: 2 },
  lessonMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  moreToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, alignSelf: 'flex-start' },
  lessonMeta: { fontSize: 12, fontWeight: '700' },
  lessonRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderWidth: 1.5, borderRadius: 12, padding: 12, flexGrow: 1, flexBasis: 260, minHeight: 44 },
  lessonText: { flex: 1 },
  lessonTitle: { fontSize: 15, fontWeight: '700' },
  lessonDesc: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  modalCard: { width: '100%', maxWidth: 560, maxHeight: '90%', borderWidth: 1.5, borderRadius: 16, overflow: 'hidden' },
  modalScroll: { padding: 16, gap: 10 },
  modalImage: { width: '100%', height: 200, borderRadius: 12, overflow: 'hidden' },
  wordRow: { flexDirection: 'row', gap: 12, paddingVertical: 6, borderBottomWidth: 1 },
  wordCell: { flex: 1, fontSize: 14 },

  // Own lessons and chapters
  slotRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  slot: { flexGrow: 1, flexBasis: 220, gap: 8 },
  slotFrame: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  slotThumb: { height: 130 },
  slotSheet: { height: 190 },
  ownRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, paddingTop: 10, flexWrap: 'wrap' },
  ownThumb: { width: 44, height: 44, borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  topicBlock: { borderWidth: 1.5, borderRadius: 12, overflow: 'hidden' },
  topicHeader: { flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  topicCheck: { width: 52, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  topicTitleButton: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, paddingRight: 12 },
  topicLessons: { paddingLeft: 52, paddingRight: 12, paddingBottom: 8, gap: 2 },
  topicLessonRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, minHeight: 40 },
  miniChip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  miniChipText: { fontSize: 11, fontWeight: '700' },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },

  // Publish bar
  publishBar: { borderTopWidth: 1, paddingTop: 12, paddingHorizontal: 16, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, ...upShadow },
  publishStatus: { flex: 1, minWidth: 220, flexDirection: 'row', alignItems: 'center', gap: 10 },
  publishDot: { width: 10, height: 10, borderRadius: 5 },
  publishText: { flexShrink: 1, fontSize: 14, fontWeight: '700' },
  publishButton: { minHeight: 48 },

  // Phone preview
  // Stays in view while the page scrolls (web).
  preview: {
    alignItems: 'center',
    gap: 10,
    width: '100%',
    maxWidth: 320,
    alignSelf: 'center',
    ...(Platform.OS === 'web' ? ({ position: 'sticky', top: 16 } as object) : {}),
  },
  phone: { width: 290, minHeight: 520, borderWidth: 8, borderColor: '#1B2430', borderRadius: 34, overflow: 'hidden' },
  phoneHeader: { paddingHorizontal: 18, paddingTop: 20, paddingBottom: 14 },
  phoneBrand: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  phoneName: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', marginTop: 2 },
  phoneWelcome: { color: '#FFFFFF', fontSize: 13, lineHeight: 18, marginTop: 6 },
  phoneSection: { fontSize: 13, fontWeight: '800', paddingHorizontal: 18, paddingTop: 14, paddingBottom: 6 },
  phoneList: { paddingHorizontal: 14, gap: 8 },
  phoneItem: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  phoneThumb: { width: 34, height: 34, borderRadius: 8, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  phoneItemText: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
  phoneEmpty: { fontSize: 13, textAlign: 'center', paddingVertical: 16 },

  // Admin
  adminRow: { borderWidth: 1.5, borderRadius: 14, padding: 14, gap: 8 },
  statusPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' },
  statusPillText: { fontSize: 12, fontWeight: '800' },
});

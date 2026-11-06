import { Platform, StyleSheet } from 'react-native';
import { STUDIO_FONT } from './studioFonts';

// A soft lift on the web; the phone app keeps flat cards.
const softShadow = Platform.OS === 'web' ? ({ boxShadow: '0 1px 2px rgba(15,23,42,0.06), 0 6px 18px rgba(15,23,42,0.05)' } as object) : {};

export const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { width: '100%', paddingHorizontal: 32, paddingTop: 24 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorCard: { margin: 16, alignSelf: 'center', width: '100%', maxWidth: 560 },
  errorScroll: { paddingBottom: 24 },

  // Header: logo, the one search field, language, theme, account
  hdr: { borderBottomWidth: 1, paddingBottom: 10, paddingHorizontal: 32, zIndex: 20, ...softShadow },
  hdrPhone: { paddingHorizontal: 16, gap: 8 },
  hdrRow: { flexDirection: 'row', alignItems: 'center', gap: 16, width: '100%' },
  hdrSearch: { flex: 1, flexDirection: 'row', justifyContent: 'center', zIndex: 20 },
  hdrFill: { flex: 1 },
  hdrTools: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hdrSearchRow: { width: '100%', zIndex: 20 },

  // Top bar

  // Layout
  layout: { gap: 20 },
  sidebarSticky: { ...(Platform.OS === 'web' ? ({ position: 'sticky', top: 24, alignSelf: 'flex-start' } as object) : {}) },
  layoutWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 32 },
  navWide: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
    width: 250,
    // The menu stays in view while a long list scrolls (web).
    ...(Platform.OS === 'web' ? ({ position: 'sticky', top: 16, alignSelf: 'flex-start' } as object) : {}),
  },
  navLabel: { fontSize: 15, fontWeight: '700' },
  main: { flex: 1, minWidth: 0, maxWidth: 1080, gap: 20 },

  // Text
  pageTitle: { fontSize: 36, fontWeight: '800', letterSpacing: -0.6 },
  sectionTitle: { fontSize: 20, fontWeight: '800' },
  sectionHeader: { gap: 4 },
  sectionSubtitle: { fontSize: 15, lineHeight: 22 },
  cardTitle: { fontSize: 17, fontWeight: '800', marginBottom: 2 },
  body: { fontSize: 14, lineHeight: 20 },
  label: { fontSize: 15, fontWeight: '800', marginBottom: 2 },
  code: { fontSize: 40, fontWeight: '800', letterSpacing: 4 },
  linkText: { fontSize: 15, fontWeight: '700' },
  divider: { height: 1, marginVertical: 10 },

  // Cards and inputs
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 12, ...softShadow },
  input: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, minHeight: 44, fontFamily: STUDIO_FONT, fontWeight: '600' },
  nameInput: { fontSize: 18, minHeight: 50, fontFamily: STUDIO_FONT, fontWeight: '800' },
  multiline: { minHeight: 160, textAlignVertical: 'top' },
  shortMultiline: { minHeight: 80, textAlignVertical: 'top' },
  search: { flexGrow: 1, flexShrink: 1, flexBasis: 240, minWidth: 200 },

  // Buttons
  button: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(15,23,42,0.1)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonAuto: { alignSelf: 'flex-start' },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.45 },
  smallButton: { minHeight: 44, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center' },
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
  statBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 84 },
  statColumn: { flex: 1, alignItems: 'stretch', justifyContent: 'flex-end' },
  statBar: { borderTopLeftRadius: 4, borderTopRightRadius: 4, minHeight: 2, overflow: 'hidden' },
  statLabels: { flexDirection: 'row', gap: 4 },
  statCount: { fontSize: 13, fontWeight: '800', textAlign: 'center', marginBottom: 2 },
  statCountSplit: { fontSize: 11 },
  statDay: { fontSize: 11, textAlign: 'center' },
  statLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  statLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statSwatch: { width: 12, height: 12, borderRadius: 3 },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  historyDay: { width: 84, fontSize: 13 },
  historyTrack: { flex: 1, height: 14 },
  historyFill: { height: '100%', flexDirection: 'row', borderTopRightRadius: 4, borderBottomRightRadius: 4, overflow: 'hidden' },
  historyValue: { width: 68, fontSize: 13, fontWeight: '800', textAlign: 'right' },
  historyBold: { fontWeight: '800' },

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
  lessonCard: { flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 130, maxWidth: 200, borderRadius: 12, overflow: 'hidden' },
  lessonThumb: { height: 80, alignItems: 'center', justifyContent: 'center' },
  lessonBadge: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  lessonBody: { paddingHorizontal: 10, paddingTop: 8, paddingBottom: 4, gap: 2 },
  lessonMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  lessonMeta: { fontSize: 12, fontWeight: '700' },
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
  slot: { flexGrow: 1, flexShrink: 1, flexBasis: 220, gap: 8 },
  slotFrame: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  slotThumb: { height: 130 },
  slotSheet: { height: 280 },
  ownThumb: { width: 44, height: 44, borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  topicBlock: { borderWidth: 1.5, borderRadius: 12, overflow: 'hidden' },
  topicHeader: { flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  topicCheck: { width: 52, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  topicTitleButton: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, paddingRight: 12 },
  topicLessons: { paddingLeft: 52, paddingRight: 12, paddingBottom: 8, gap: 2 },
  topicLessonRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },

  // Phone-sized screens: tighter spacing, a scrolling tab strip instead of tall nav cards,
  // a one-line top bar and a compact publish bar.
  scrollPhone: { paddingHorizontal: 16, paddingTop: 12 },
  layoutPhone: { gap: 14 },
  fab: { position: 'absolute', right: 16, bottom: 16, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, borderRadius: 26, paddingHorizontal: 20, ...softShadow },
  previewToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, minHeight: 48 },

  // Publish bar
  publishText: { flexShrink: 1, fontSize: 14, fontWeight: '700' },
  undoBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderTopWidth: 1, paddingHorizontal: 16, paddingVertical: 8 },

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

  // Admin
  adminRow: { borderWidth: 1.5, borderRadius: 14, padding: 14, gap: 8 },
  statusPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' },
  statusPillText: { fontSize: 12, fontWeight: '800' },
});

import type { AppSettings, Category, DailyAnchor, HorizonGoal } from './types'

export const MINERAL_PALETTE: { name: string; hex: string }[] = [
  { name: 'Slate Blue', hex: '#4F6D8A' },
  { name: 'Sage', hex: '#5C7C66' },
  { name: 'Terracotta', hex: '#B56A55' },
  { name: 'Plum Ash', hex: '#7C6482' },
  { name: 'Warm Ochre', hex: '#A8884E' },
  { name: 'Eucalyptus', hex: '#588182' },
  { name: 'Sandstone', hex: '#9A8470' },
  { name: 'Deep Olive', hex: '#6B7454' },
  { name: 'Indigo Mist', hex: '#5C6488' },
  { name: 'Rose Clay', hex: '#A66E76' }
]

export const CATEGORY_ICONS: string[] = [
  'Compass',
  'PenTool',
  'BookOpen',
  'Sun',
  'Heart',
  'Coffee',
  'Sparkles',
  'Leaf',
  'Code2',
  'Music',
  'Briefcase',
  'Moon'
]

/**
 * Curated 6-Pillar Research & Life Taxonomy.
 * Stable parent IDs (craft, mind, vitality, connection, leisure, life) guarantee
 * 100% backwards compatibility with existing archived daily JSON files.
 */
export const DEFAULT_CATEGORIES: Category[] = [
  {
    id: 'craft',
    name: 'Research & Lab',
    color: '#4F6D8A',
    icon: 'Code2',
    energy: 'high',
    subCategories: [
      { id: 'craft-exp', name: 'Experiments & Code' },
      { id: 'craft-papers', name: 'Papers & Literature' },
      { id: 'craft-write', name: 'Writing & Slides' },
      { id: 'craft-build', name: 'Engineering & Build' }
    ]
  },
  {
    id: 'mind',
    name: 'Study & Reading',
    color: '#7C6482',
    icon: 'BookOpen',
    energy: 'high',
    subCategories: [
      { id: 'mind-course', name: 'Coursework & Lectures' },
      { id: 'mind-study', name: 'Theory & Foundations' },
      { id: 'mind-read', name: 'Independent Reading' },
      { id: 'mind-reflect', name: 'Notes & Reflection' }
    ]
  },
  {
    id: 'vitality',
    name: 'Rest & Recharge',
    color: '#5C7C66',
    icon: 'Sun',
    energy: 'restorative',
    subCategories: [
      { id: 'vitality-sleep', name: 'Sleep' },
      { id: 'vitality-nap', name: 'Nap & Midday Rest' },
      { id: 'vitality-meals', name: 'Meals & Tea' },
      { id: 'vitality-move', name: 'Walk & Movement' }
    ]
  },
  {
    id: 'connection',
    name: 'Experiences & Outings',
    color: '#B56A55',
    icon: 'Compass',
    energy: 'restorative',
    subCategories: [
      { id: 'connection-citywalk', name: 'Citywalk & Wandering' },
      { id: 'connection-dining', name: 'Dining & Gatherings' },
      { id: 'connection-trips', name: 'Trips & Excursions' },
      { id: 'connection-friends', name: 'Friends & Conversations' }
    ]
  },
  {
    id: 'leisure',
    name: 'Unwind & Culture',
    color: '#588182',
    icon: 'Coffee',
    energy: 'restorative',
    subCategories: [
      { id: 'leisure-art', name: 'Film, Music & Art' },
      { id: 'leisure-hobby', name: 'Games & Hobbies' },
      { id: 'leisure-unwind', name: 'Slow Unwinding' }
    ]
  },
  {
    id: 'life',
    name: 'Life & Admin',
    color: '#A8884E',
    icon: 'Briefcase',
    energy: 'low',
    subCategories: [
      { id: 'life-errands', name: 'Errands & Chores' },
      { id: 'life-commute', name: 'Commute' },
      { id: 'life-planning', name: 'Planning & Inbox' }
    ]
  }
]

export const DEFAULT_ANCHORS: DailyAnchor[] = [
  {
    id: 'anc_sleep',
    startMin: 0,
    endMin: 450, // 00:00 - 07:30
    title: 'Sleep',
    categoryId: 'vitality',
    subCategoryId: 'vitality-sleep',
    enabled: true
  },
  {
    id: 'anc_lunch',
    startMin: 720,
    endMin: 780, // 12:00 - 13:00
    title: 'Lunch & unhurried break',
    categoryId: 'vitality',
    subCategoryId: 'vitality-meals',
    enabled: true
  },
  {
    id: 'anc_nap',
    startMin: 780,
    endMin: 825, // 13:00 - 13:45
    title: 'Midday nap & reset',
    categoryId: 'vitality',
    subCategoryId: 'vitality-nap',
    enabled: true
  },
  {
    id: 'anc_walk',
    startMin: 1050,
    endMin: 1095, // 17:30 - 18:15
    title: 'Evening walk outdoors',
    categoryId: 'vitality',
    subCategoryId: 'vitality-move',
    enabled: true
  }
]

export const DEFAULT_GOALS: HorizonGoal[] = [
  {
    id: 'goal_research',
    title: 'Research & Lab Momentum',
    subtitle: 'Experiments, code, papers & steady scientific craft',
    targetHours: 14,
    period: 'week',
    categoryIds: ['craft'],
    subCategoryIds: ['craft-exp', 'craft-papers', 'craft-write', 'craft-build'],
    keywords: [],
    color: '#4F6D8A',
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'goal_coursework',
    title: 'Coursework & Foundations',
    subtitle: 'Building deep understanding across classes and core theory',
    targetHours: 8,
    period: 'week',
    categoryIds: ['mind'],
    subCategoryIds: ['mind-course', 'mind-study'],
    keywords: [],
    color: '#7C6482',
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'goal_reading',
    title: 'Independent Reading',
    subtitle: 'Books and long-form essays beyond coursework & deadlines',
    targetHours: 4,
    period: 'week',
    categoryIds: ['mind'],
    subCategoryIds: ['mind-read'],
    keywords: [],
    color: '#5C6488',
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'goal_walks',
    title: 'Daylight Walks & Movement',
    subtitle: 'Stepping outside daily to restore clarity and rhythm',
    targetHours: 4,
    period: 'week',
    categoryIds: ['vitality'],
    subCategoryIds: ['vitality-move'],
    keywords: [],
    color: '#5C7C66',
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'goal_experiences',
    title: 'Citywalks & Real-World Life',
    subtitle: 'Gatherings, wandering new streets, dining & short trips',
    targetHours: 10,
    period: 'month',
    categoryIds: ['connection'],
    subCategoryIds: ['connection-citywalk', 'connection-dining', 'connection-trips'],
    keywords: [],
    color: '#B56A55',
    createdAt: '2026-01-01T00:00:00.000Z'
  }
]

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'alabaster',
  fontPreset: 'editorial',
  globalHotkey: 'Alt+Shift+Space',
  snapMinutes: 15,
  timelineDensity: 'balanced',
  todayColumns: 1,
  twoDayLeftRatio: 0.4,
  planPaneRatio: 0.38,
  rightPaneWidth: 360,
  sidebarCollapsed: false,
  showPlanTrack: true,
  planTrackInitialized: true,
  nudgeIntervalMin: 0,
  launchAtLogin: false,
  closeToTray: true,
  ai: {
    enabled: false,
    provider: 'deepseek',
    endpoint: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    apiKey: ''
  }
}

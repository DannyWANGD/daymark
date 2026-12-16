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

export const DEFAULT_CATEGORIES: Category[] = [
  {
    id: 'craft',
    name: 'Craft',
    color: '#4F6D8A',
    icon: 'PenTool',
    energy: 'high',
    subCategories: [
      { id: 'craft-deep', name: 'Deep Work' },
      { id: 'craft-build', name: 'Engineering' },
      { id: 'craft-write', name: 'Writing & Design' }
    ]
  },
  {
    id: 'mind',
    name: 'Mind',
    color: '#7C6482',
    icon: 'BookOpen',
    energy: 'high',
    subCategories: [
      { id: 'mind-read', name: 'Reading' },
      { id: 'mind-study', name: 'Learning' },
      { id: 'mind-reflect', name: 'Reflection' }
    ]
  },
  {
    id: 'vitality',
    name: 'Vitality',
    color: '#5C7C66',
    icon: 'Sun',
    energy: 'restorative',
    subCategories: [
      { id: 'vitality-sleep', name: 'Sleep' },
      { id: 'vitality-move', name: 'Exercise & Walk' },
      { id: 'vitality-meals', name: 'Nourishment' }
    ]
  },
  {
    id: 'connection',
    name: 'Connection',
    color: '#B56A55',
    icon: 'Heart',
    energy: 'neutral',
    subCategories: [
      { id: 'connection-friends', name: 'Friends & Family' },
      { id: 'connection-collab', name: 'Conversations' }
    ]
  },
  {
    id: 'life',
    name: 'Life & Admin',
    color: '#A8884E',
    icon: 'Compass',
    energy: 'low',
    subCategories: [
      { id: 'life-errands', name: 'Errands & Chores' },
      { id: 'life-commute', name: 'Commute' },
      { id: 'life-planning', name: 'Planning' }
    ]
  },
  {
    id: 'leisure',
    name: 'Rest & Leisure',
    color: '#588182',
    icon: 'Coffee',
    energy: 'restorative',
    subCategories: [
      { id: 'leisure-unwind', name: 'Unwinding' },
      { id: 'leisure-art', name: 'Film & Music' },
      { id: 'leisure-quiet', name: 'Quiet Time' }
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
    id: 'anc_walk',
    startMin: 1080,
    endMin: 1125, // 18:00 - 18:45
    title: 'Evening walk',
    categoryId: 'vitality',
    subCategoryId: 'vitality-move',
    enabled: true
  }
]

export const DEFAULT_GOALS: HorizonGoal[] = [
  {
    id: 'goal_craft',
    title: 'Engineering & Deep Build',
    subtitle: 'Focused building and technical mastery without rushing',
    targetHours: 14,
    period: 'week',
    categoryIds: ['craft'],
    subCategoryIds: ['craft-build', 'craft-deep'],
    keywords: [],
    color: '#4F6D8A',
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'goal_vitality',
    title: 'Outdoor Movement & Walks',
    subtitle: 'Sunlight, footsteps, and restoring physical clarity',
    targetHours: 4,
    period: 'week',
    categoryIds: ['vitality'],
    subCategoryIds: ['vitality-move'],
    keywords: [],
    color: '#5C7C66',
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'goal_mind',
    title: 'Year of Deep Reading',
    subtitle: 'Books and long-form essays that expand perspective',
    targetHours: 100,
    period: 'year',
    categoryIds: ['mind'],
    subCategoryIds: ['mind-read'],
    keywords: [],
    color: '#7C6482',
    createdAt: '2026-01-01T00:00:00.000Z'
  }
]

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'alabaster',
  fontPreset: 'editorial',
  globalHotkey: 'Alt+Shift+Space',
  snapMinutes: 15,
  timelineDensity: 'balanced',
  todayColumns: 2,
  twoDayLeftRatio: 0.4,
  rightPaneWidth: 340,
  showPlanTrack: false,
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

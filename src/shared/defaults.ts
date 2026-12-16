import type { AppSettings, Category } from './types'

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

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'alabaster',
  fontPreset: 'editorial',
  globalHotkey: 'Alt+Shift+Space',
  snapMinutes: 15,
  timelineDensity: 'balanced',
  closeToTray: true,
  ai: {
    enabled: false,
    provider: 'deepseek',
    endpoint: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    apiKey: ''
  }
}

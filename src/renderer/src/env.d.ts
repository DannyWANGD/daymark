/// <reference types="vite/client" />
import type { DaymarkAPI } from '@shared/types'

declare global {
  interface Window {
    daymark: DaymarkAPI
  }
}

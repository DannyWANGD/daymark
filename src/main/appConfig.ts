import { promises as fs } from 'fs'
import { join } from 'path'

export interface VaultPointer {
  vaultPath: string | null
}

export async function readVaultPointer(userDataDir: string): Promise<VaultPointer> {
  const file = join(userDataDir, 'daymark-pointer.json')
  try {
    const raw = await fs.readFile(file, 'utf8')
    const parsed = JSON.parse(raw) as Partial<VaultPointer>
    return {
      vaultPath: typeof parsed.vaultPath === 'string' && parsed.vaultPath.trim() ? parsed.vaultPath : null
    }
  } catch {
    return { vaultPath: null }
  }
}

export async function writeVaultPointer(userDataDir: string, vaultPath: string | null): Promise<void> {
  await fs.mkdir(userDataDir, { recursive: true })
  const file = join(userDataDir, 'daymark-pointer.json')
  await fs.writeFile(file, JSON.stringify({ vaultPath }, null, 2) + '\n', 'utf8')
}

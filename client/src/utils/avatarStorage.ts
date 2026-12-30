import { DEFAULT_AVATAR, type AvatarConfig } from '@raja-rani/shared';

const STORAGE_KEY = 'raja_rani_avatar_v1';

export function loadSavedAvatar(): AvatarConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AVATAR };
    const parsed = JSON.parse(raw) as Partial<AvatarConfig>;
    return {
      ...DEFAULT_AVATAR,
      ...parsed,
      gender: parsed.gender === 'female' ? 'female' : 'male',
      outfit: parsed.outfit ?? 'casual',
    };
  } catch {
    return { ...DEFAULT_AVATAR };
  }
}

export function saveAvatar(avatar: AvatarConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(avatar));
  } catch {
    // Ignore storage quota errors in restricted webviews
  }
}

import { MenuItem } from '../types';

export const PRESET_SET_GROUPS = ['Ailə seti', 'Dostlar seti', 'Sərfəli menyu'] as const;

export function getSetGroupName(item: Pick<MenuItem, 'name' | 'subtitle'>): string {
  const sub = item.subtitle?.trim();
  if (sub) {
    for (const preset of PRESET_SET_GROUPS) {
      if (sub.toLowerCase() === preset.toLowerCase()) {
        return preset;
      }
    }
    return sub;
  }

  const nameLower = item.name.toLowerCase();
  for (const preset of PRESET_SET_GROUPS) {
    if (nameLower.startsWith(preset.toLowerCase())) {
      return preset;
    }
  }

  return 'Digər setlər';
}

export interface SetGroupInfo {
  name: string;
  count: number;
}

export function extractSetGroups(sets: MenuItem[]): SetGroupInfo[] {
  const counts = new Map<string, number>();

  for (const s of sets) {
    const group = getSetGroupName(s);
    counts.set(group, (counts.get(group) ?? 0) + 1);
  }

  const ordered: SetGroupInfo[] = [];
  for (const preset of PRESET_SET_GROUPS) {
    const count = counts.get(preset);
    if (count && count > 0) {
      ordered.push({ name: preset, count });
      counts.delete(preset);
    }
  }

  for (const [name, count] of counts.entries()) {
    ordered.push({ name, count });
  }

  return ordered;
}

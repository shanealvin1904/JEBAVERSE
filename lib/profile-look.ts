import definition from '../public/cinema/profile-look.json';
export const PROFILE_LOOK_DEFAULTS = definition.defaults;
export function profileLook(raw: any) {
  const a = raw && typeof raw === 'object' ? raw : {},
    out: Record<string, string | number> = { ...PROFILE_LOOK_DEFAULTS };
  for (const [key, values] of Object.entries(definition.enums))
    if ((values as string[]).includes(a[key])) out[key] = a[key];
  for (const [key, [min, max]] of Object.entries(definition.ranges))
    if (Number.isInteger(a[key]) && a[key] >= min && a[key] <= max) out[key] = a[key];
  return out;
}
export function validProfileLook(a: any) {
  for (const [key, values] of Object.entries(definition.enums))
    if (a[key] !== undefined && !(values as string[]).includes(a[key])) return false;
  for (const [key, [min, max]] of Object.entries(definition.ranges))
    if (a[key] !== undefined && (!Number.isInteger(a[key]) || a[key] < min || a[key] > max))
      return false;
  return true;
}

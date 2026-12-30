export function ordinal(n) {
  const mod100 = n % 100;
  if ([11, 12, 13].includes(mod100)) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`;
}

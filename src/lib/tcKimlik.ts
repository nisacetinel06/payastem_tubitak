export function isValidTCKimlik(value: string): boolean {
  if (!/^\d{11}$/.test(value) || value[0] === '0') return false
  const digits = [...value].map(Number)
  const odd = digits[0] + digits[2] + digits[4] + digits[6] + digits[8]
  const even = digits[1] + digits[3] + digits[5] + digits[7]
  return (odd * 7 - even) % 10 === digits[9] && digits.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === digits[10]
}

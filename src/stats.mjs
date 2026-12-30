export function stats(numbers) {
  const min = Math.min(...numbers)
  const max = Math.max(...numbers)
  const sum = numbers.reduce((acc, n) => acc + n, 0)
  const mean = sum / numbers.length
  return { min, max, mean }
}

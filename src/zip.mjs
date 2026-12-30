/**
 * Zips arrays into tuples, pairing elements at each index.
 * Truncated to the length of the shortest input array.
 * Does not mutate any input array.
 *
 * @param {...Array} arrays - Arrays to zip together.
 * @returns {Array} New array of tuples.
 */
export function zip(...arrays) {
  if (arrays.length === 0) return [];
  const minLength = Math.min(...arrays.map((arr) => arr.length));
  const result = [];
  for (let i = 0; i < minLength; i++) {
    result.push(arrays.map((arr) => arr[i]));
  }
  return result;
}

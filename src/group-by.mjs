export function groupBy(array, fn) {
  const result = {};
  for (let index = 0; index < array.length; index++) {
    const item = array[index];
    const key = fn(item, index, array);
    if (Object.hasOwn(result, key)) result[key].push(item);
    else result[key] = [item];
  }
  return result;
}

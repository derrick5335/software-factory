export function groupBy(array, fn) {
  const result = {};
  array.forEach((item, index) => {
    const key = fn(item, index, array);
    (Object.hasOwn(result, key) ? result[key] : (result[key] = [])).push(item);
  });
  return result;
}

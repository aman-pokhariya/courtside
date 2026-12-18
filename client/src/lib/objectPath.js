// Read and write nested values with a dotted path, like "socials.github".

export function getIn(object, path) {
  return path.split('.').reduce((value, key) => (value == null ? undefined : value[key]), object);
}

export function setIn(object, path, value) {
  const keys = path.split('.');
  let current = object;
  keys.slice(0, -1).forEach((key) => {
    current[key] ??= {};
    current = current[key];
  });
  current[keys.at(-1)] = value;
  return object;
}

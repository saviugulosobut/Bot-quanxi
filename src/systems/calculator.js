'use strict';
function calculate(text) {
  if (text.length > 150 || !/^[\d.()+*/%\s-]+$/.test(text))
    throw new Error('expressão inválida');
  const tokens = text.match(/(?:\d+(?:\.\d*)?|\.\d+)|[()+*/%\-]/g) || [];
  let i = 0;
  function atom(depth) {
    if (depth > 40) throw new Error('expressão muito profunda');
    if (tokens[i] === '-') {
      i++;
      return -atom(depth + 1);
    }
    if (tokens[i] === '+') {
      i++;
      return atom(depth + 1);
    }
    if (tokens[i] === '(') {
      i++;
      const n = sum(depth + 1);
      if (tokens[i++] !== ')') throw new Error('parênteses inválidos');
      return n;
    }
    const v = tokens[i++];
    if (!v || !/^\d|^\.\d/.test(v)) throw new Error('número esperado');
    return Number(v);
  }
  function product(depth) {
    let n = atom(depth);
    while (['*', '/', '%'].includes(tokens[i])) {
      const op = tokens[i++],
        v = atom(depth);
      n = op === '*' ? n * v : op === '/' ? n / v : n % v;
    }
    return n;
  }
  function sum(depth) {
    let n = product(depth);
    while (['+', '-'].includes(tokens[i])) {
      const op = tokens[i++],
        v = product(depth);
      n = op === '+' ? n + v : n - v;
    }
    return n;
  }
  const result = sum(0);
  if (i !== tokens.length || !Number.isFinite(result))
    throw new Error('expressão inválida');
  return result;
}
module.exports = { calculate };

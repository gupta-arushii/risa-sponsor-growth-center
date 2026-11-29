// Small, safe arithmetic evaluator for the copilot (no eval). Supports + - * / ^ % ( ) and
// round(x[,dp]), min, max, abs, sqrt, sum, avg.
export function calculate(expr: string): number {
  const s = expr.replace(/[₹_]/g, '');
  let i = 0;
  const peek = () => s[i];
  const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
  const fns: Record<string, (...a: number[]) => number> = {
    round: (x, dp = 0) => { const f = 10 ** dp; return Math.round(x * f) / f; },
    min: Math.min, max: Math.max, abs: Math.abs, sqrt: Math.sqrt,
    sum: (...a) => a.reduce((x, y) => x + y, 0), avg: (...a) => a.reduce((x, y) => x + y, 0) / a.length,
  };
  function expression(): number { let v = term(); ws(); while (peek() === '+' || peek() === '-') { const op = s[i++]; const r = term(); v = op === '+' ? v + r : v - r; ws(); } return v; }
  function term(): number { let v = power(); ws(); while (peek() === '*' || peek() === '/' || peek() === '%') { const op = s[i++]; const r = power(); v = op === '*' ? v * r : op === '/' ? v / r : v % r; ws(); } return v; }
  function power(): number { const b = unary(); ws(); if (peek() === '^') { i++; return b ** power(); } return b; }
  function unary(): number { ws(); if (peek() === '-') { i++; return -unary(); } if (peek() === '+') { i++; return unary(); } return primary(); }
  function primary(): number {
    ws();
    if (peek() === '(') { i++; const v = expression(); ws(); if (s[i++] !== ')') throw new Error('Missing )'); return v; }
    const m = /^[a-z]+/i.exec(s.slice(i));
    if (m) {
      const name = m[0].toLowerCase(); i += m[0].length; ws();
      if (!fns[name]) throw new Error(`Unknown function ${name}`);
      if (s[i++] !== '(') throw new Error('Expected ( after function');
      const args: number[] = []; ws();
      if (peek() !== ')') { args.push(expression()); ws(); while (peek() === ',') { i++; args.push(expression()); ws(); } }
      if (s[i++] !== ')') throw new Error('Missing ) after arguments');
      return fns[name](...args);
    }
    const n = /^\d+(\.\d+)?(e[+-]?\d+)?/i.exec(s.slice(i));
    if (!n) throw new Error(`Unexpected token at "${s.slice(i, i + 10)}"`);
    i += n[0].length;
    return parseFloat(n[0]);
  }
  const v = expression(); ws();
  if (i < s.length) throw new Error(`Unexpected trailing input "${s.slice(i)}"`);
  if (!Number.isFinite(v)) throw new Error('Result is not a finite number');
  return v;
}

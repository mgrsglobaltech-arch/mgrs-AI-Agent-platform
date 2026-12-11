/**
 * Playbook condition language (PRD ENG-04).
 *
 *   interested && budget >= 8000000 && timeline_months <= 3
 *   !interested || wrong_number
 *   outcome == "positive" && attempts < 3
 *
 * Supports: identifiers, numbers, "strings", true/false/null,
 * == != > >= < <=, && || !, and parentheses. No function calls, no side effects.
 */

export type Node =
  | { kind: "lit"; value: string | number | boolean | null }
  | { kind: "id"; name: string }
  | { kind: "not"; expr: Node }
  | { kind: "bin"; op: string; left: Node; right: Node };

type Tok = { t: "num" | "str" | "id" | "op" | "lp" | "rp"; v: string; pos: number };

export class ConditionError extends Error {}

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "(") { out.push({ t: "lp", v: c, pos: i++ }); continue; }
    if (c === ")") { out.push({ t: "rp", v: c, pos: i++ }); continue; }
    const two = src.slice(i, i + 2);
    if (["&&", "||", "==", "!=", ">=", "<="].includes(two)) { out.push({ t: "op", v: two, pos: i }); i += 2; continue; }
    if (["!", ">", "<"].includes(c)) { out.push({ t: "op", v: c, pos: i++ }); continue; }
    if (c === '"' || c === "'") {
      const end = src.indexOf(c, i + 1);
      if (end < 0) throw new ConditionError(`Unclosed text starting at position ${i + 1}`);
      out.push({ t: "str", v: src.slice(i + 1, end), pos: i });
      i = end + 1;
      continue;
    }
    const num = /^\d+(\.\d+)?/.exec(src.slice(i));
    if (num) { out.push({ t: "num", v: num[0], pos: i }); i += num[0].length; continue; }
    const ident = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(src.slice(i));
    if (ident) { out.push({ t: "id", v: ident[0], pos: i }); i += ident[0].length; continue; }
    throw new ConditionError(`Unexpected character "${c}" at position ${i + 1}`);
  }
  return out;
}

export function parseCondition(src: string): Node {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.t === "op" && peek()!.v === v;

  function primary(): Node {
    const tk = toks[p++];
    if (!tk) throw new ConditionError("Condition ends too early");
    if (tk.t === "lp") {
      const e = or();
      if (toks[p++]?.t !== "rp") throw new ConditionError("Missing closing bracket");
      return e;
    }
    if (tk.t === "num") return { kind: "lit", value: Number(tk.v) };
    if (tk.t === "str") return { kind: "lit", value: tk.v };
    if (tk.t === "id") {
      if (tk.v === "true") return { kind: "lit", value: true };
      if (tk.v === "false") return { kind: "lit", value: false };
      if (tk.v === "null") return { kind: "lit", value: null };
      return { kind: "id", name: tk.v };
    }
    throw new ConditionError(`Unexpected "${tk.v}" at position ${tk.pos + 1}`);
  }
  function unary(): Node {
    if (isOp("!")) { p++; return { kind: "not", expr: unary() }; }
    return primary();
  }
  function cmp(): Node {
    let left = unary();
    while (peek()?.t === "op" && ["==", "!=", ">", ">=", "<", "<="].includes(peek()!.v)) {
      const op = toks[p++].v;
      left = { kind: "bin", op, left, right: unary() };
    }
    return left;
  }
  function and(): Node {
    let left = cmp();
    while (isOp("&&")) { p++; left = { kind: "bin", op: "&&", left, right: cmp() }; }
    return left;
  }
  function or(): Node {
    let left = and();
    while (isOp("||")) { p++; left = { kind: "bin", op: "||", left, right: and() }; }
    return left;
  }

  if (toks.length === 0) throw new ConditionError("Condition is empty");
  const node = or();
  if (p !== toks.length) throw new ConditionError(`Unexpected "${toks[p].v}" at position ${toks[p].pos + 1}`);
  return node;
}

/** Names the condition reads, used by the validator to check they exist. */
export function identifiers(node: Node, acc = new Set<string>()): Set<string> {
  if (node.kind === "id") acc.add(node.name);
  else if (node.kind === "not") identifiers(node.expr, acc);
  else if (node.kind === "bin") { identifiers(node.left, acc); identifiers(node.right, acc); }
  return acc;
}

export type Scope = Record<string, unknown>;

function lookup(scope: Scope, name: string): unknown {
  return name.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Scope)[k] : undefined), scope);
}

export function evaluate(node: Node, scope: Scope): unknown {
  switch (node.kind) {
    case "lit": return node.value;
    case "id": return lookup(scope, node.name);
    case "not": return !evaluate(node.expr, scope);
    case "bin": {
      if (node.op === "&&") return Boolean(evaluate(node.left, scope)) && Boolean(evaluate(node.right, scope));
      if (node.op === "||") return Boolean(evaluate(node.left, scope)) || Boolean(evaluate(node.right, scope));
      const l = evaluate(node.left, scope);
      const r = evaluate(node.right, scope);
      if (node.op === "==") return l === r;
      if (node.op === "!=") return l !== r;
      // Comparisons with a missing value are false, never an error.
      if (l === undefined || l === null || r === undefined || r === null) return false;
      if (node.op === ">") return (l as number) > (r as number);
      if (node.op === ">=") return (l as number) >= (r as number);
      if (node.op === "<") return (l as number) < (r as number);
      if (node.op === "<=") return (l as number) <= (r as number);
      throw new ConditionError(`Unknown operator ${node.op}`);
    }
  }
}

export function check(src: string, scope: Scope): boolean {
  return Boolean(evaluate(parseCondition(src), scope));
}

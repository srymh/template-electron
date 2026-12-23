// oxlint の JS プラグイン（アルファ版の機能）。oxfmt と組み込みルールでは指定できない書式を強制する。

/** 複数行の if 文の直後に文やコメントが続くとき、空行を求める。1 行の if は対象にしない。 */
const blankLineAfterIf = {
  meta: {
    type: 'layout',
    fixable: 'whitespace',
    messages: { missing: '複数行の if の後は 1 行空けてください。' },
    schema: [],
  },
  create(context) {
    const { sourceCode } = context

    const check = (statements) => {
      // 最後の文は、後ろに続く文が無いので調べない
      for (const statement of statements.slice(0, -1)) {
        if (statement.type !== 'IfStatement') continue
        if (statement.loc.start.line === statement.loc.end.line) continue

        // 閉じ括弧と同じ行のコメントは if の一部とみなし、その後ろに空行を求める
        const endLine = statement.loc.end.line
        let last = statement
        let next = sourceCode.getTokenAfter(last, { includeComments: true })
        while (next && next.loc.start.line === endLine && next.loc.end.line === endLine) {
          last = next
          next = sourceCode.getTokenAfter(last, { includeComments: true })
        }

        if (!next || next.loc.start.line !== endLine + 1) continue
        context.report({
          node: statement,
          messageId: 'missing',
          fix: (fixer) => fixer.insertTextAfter(last, '\n'),
        })
      }
    }

    return {
      Program: (node) => check(node.body),
      BlockStatement: (node) => check(node.body),
      StaticBlock: (node) => check(node.body),
      SwitchCase: (node) => check(node.consequent),
    }
  },
}

export default {
  meta: { name: 'style' },
  rules: { 'blank-line-after-if': blankLineAfterIf },
}

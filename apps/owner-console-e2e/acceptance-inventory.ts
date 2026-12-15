// Run from the repository root with the Owner Console tsconfig (see S02).
import { readFileSync, readdirSync } from 'node:fs';
import ts from 'typescript';
import { flattenNav } from '../owner-console/src/app/owner-nav';
import { OWNER_CONSOLE_MUTATION_MATRIX } from '../owner-console/src/app/owner-console-mutation-matrix.fixture';

const nav = flattenNav();
const matrix = OWNER_CONSOLE_MUTATION_MATRIX;
const rows: string[][] = [];
const base = 'apps/owner-console/src/app/services';
for (const name of readdirSync(base)
  .filter((n) => n.endsWith('.service.ts'))
  .sort()) {
  const source = ts.createSourceFile(
    name,
    readFileSync(base + '/' + name, 'utf8'),
    ts.ScriptTarget.Latest,
    true
  );
  function visit(node: ts.Node) {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression)
    ) {
      const client = node.expression.expression.getText(source);
      const method = node.expression.name.text;
      const direct = client === 'this.http';
      const generated = /Controller[A-Z]/.test(method);
      if (direct || generated) {
        let parent: ts.Node | undefined = node.parent;
        while (parent && !ts.isMethodDeclaration(parent))
          parent = parent.parent;
        rows.push([
          name.replace('.service.ts', ''),
          parent?.name.getText(source) ?? 'initializer',
          direct ? method.toUpperCase() : 'SDK',
          direct ? node.arguments[0]?.getText(source) ?? '' : method,
        ]);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
function table(headers: string[], body: string[][]) {
  console.log('| ' + headers.join(' | ') + ' |');
  console.log('|' + headers.map(() => '---').join('|') + '|');
  for (const row of body)
    console.log(
      '| ' +
        row
          .map((cell) =>
            cell.replace(/\|/g, '\\|').replace(/\s+/g, ' ').replace(/`/g, '')
          )
          .join(' | ') +
        ' |'
    );
}
console.log(
  '# S02 Owner Console inventory\n\nGenerated from the navigation model, mutation fixture and service clients. These lists overlap. Client calls can include unused helpers and omit requests made inside shared components. A shell-only page still needs server authorization. See [trial results](2026-12-14-owner-console.md) for evidence limits.\n'
);
console.log('## ' + nav.length + ' navigation entries\n');
table(
  ['Group', 'Page', 'Path', 'Additional page permission'],
  nav.map(({ group, leaf }) => [
    group.id,
    leaf.label,
    leaf.path,
    leaf.requiredPermission ?? 'Shell only',
  ])
);
console.log('\n## ' + matrix.length + ' documented mutation workflows\n');
table(
  ['Workflow', 'Endpoint', 'Expected permission'],
  matrix.map((m) => [m.feature, m.apiEndpoint, m.requiredPermission])
);
console.log(
  '\n## ' +
    rows.length +
    ' HTTP and generated client call sites\n\nExpressions retain service-local variable names. SDK rows show the generated client method.\n'
);
table(['Service', 'Operation', 'Transport', 'Expression'], rows);

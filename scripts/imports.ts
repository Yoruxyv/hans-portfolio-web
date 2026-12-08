import { readdirSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from '@astrojs/compiler/sync';
import type { Node as AstroNode } from '@astrojs/compiler/types';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = join(root, 'src');
const code = /\.(?:astro|[cm]?[jt]sx?)$/;
const ignored = new Set([
  'node_modules',
  'dist',
  '.astro',
  '.git',
  'coverage',
  'playwright-report',
  'test-results',
  '.quality',
]);
const virtualModules = new Set([
  'astro:content',
  'astro:env/client',
  'astro:env/server',
  'astro:transitions',
]);
const posix = (value: string) => value.split(sep).join('/');
const owner = (value: string) => value.split('/')[0];

export async function walk(dir: string): Promise<string[]> {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(path)));
    else if (entry.isFile() && code.test(entry.name)) files.push(path);
  }
  return files.sort();
}

type ImportEdit = { start: number; end: number; value: string };
type Reference = {
  start: number;
  end: number;
  value?: string;
  client: boolean;
  typeOnly: boolean;
  attribute?: boolean;
};

function isTypeOnly(node: ts.ImportDeclaration | ts.ExportDeclaration) {
  if (ts.isExportDeclaration(node)) {
    const list = node.exportClause;
    return (
      node.isTypeOnly ||
      Boolean(
        list &&
        ts.isNamedExports(list) &&
        list.elements.length &&
        list.elements.every((item) => item.isTypeOnly),
      )
    );
  }
  const clause = node.importClause;
  const list = clause?.namedBindings;
  return Boolean(
    clause?.phaseModifier === ts.SyntaxKind.TypeKeyword ||
    (clause &&
      !clause.name &&
      list &&
      ts.isNamedImports(list) &&
      list.elements.length &&
      list.elements.every((item) => item.isTypeOnly)),
  );
}

function isModuleCall(expression: ts.Expression) {
  if (expression.kind === ts.SyntaxKind.ImportKeyword) return true;
  if (ts.isIdentifier(expression)) return expression.text === 'require';
  if (!ts.isPropertyAccessExpression(expression)) return false;
  const owner = expression.expression;
  return (
    ts.isMetaProperty(owner) &&
    owner.keywordToken === ts.SyntaxKind.ImportKeyword &&
    expression.name.text.startsWith('glob')
  );
}

function syntaxReferences(text: string, file: string, offset: number, client: boolean) {
  const references: Reference[] = [];
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  function record(node: ts.Node, literal: ts.Node | undefined, typeOnly: boolean) {
    if (literal && ts.isStringLiteralLike(literal)) {
      references.push({
        start: offset + literal.getStart(tree) + 1,
        end: offset + literal.end - 1,
        value: literal.text,
        client,
        typeOnly,
      });
    } else {
      references.push({
        start: offset + node.getStart(tree),
        end: offset + node.end,
        client,
        typeOnly,
      });
    }
  }

  function visit(node: ts.Node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) record(node, node.moduleSpecifier, isTypeOnly(node));
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      record(node, node.moduleReference.expression, node.isTypeOnly);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      record(node, node.argument.literal, true);
    } else if (ts.isCallExpression(node) && isModuleCall(node.expression)) {
      record(
        node,
        ts.isPropertyAccessExpression(node.expression) ? undefined : node.arguments[0],
        false,
      );
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return references;
}

function scriptReferences(
  node: Extract<AstroNode, { type: 'element' }>,
  text: string,
  start: number,
) {
  const type = node.attributes.find((item) => item.name === 'type');
  const mime =
    type?.kind === 'quoted'
      ? type.value.split(';')[0]?.trim().toLowerCase()
      : undefined;
  if (mime === 'importmap')
    return [{ start, end: start, client: true, typeOnly: false }];
  if (
    mime &&
    /^(?:application\/((?:ld\+)?json)|text\/plain|speculationrules)$/.test(mime)
  ) {
    return [];
  }
  const src = node.attributes.find((item) => item.name === 'src');
  if (src)
    return [
      {
        start,
        end: start,
        ...(src.kind === 'quoted' ? { value: src.value } : {}),
        client: true,
        typeOnly: false,
        attribute: true,
      },
    ];
  return node.children.flatMap((child) => {
    if (child.type !== 'text' || !child.value) return [];
    const codeStart = text.indexOf(child.value, start);
    return codeStart < 0
      ? []
      : syntaxReferences(child.value, 'script.ts', codeStart, true);
  });
}

export function moduleReferencesIn(text: string, file: string): Reference[] {
  if (extname(file) !== '.astro') return syntaxReferences(text, file, 0, false);
  const { ast } = parse(text, { position: true });
  const result: Reference[] = [];
  const bytes = Buffer.from(text);
  function visit(node: AstroNode) {
    const offset = node.position?.start.offset;
    const start =
      offset === undefined ? undefined : bytes.subarray(0, offset).toString().length;
    if (start !== undefined && node.type === 'frontmatter') {
      result.push(...syntaxReferences(node.value, 'frontmatter.ts', start + 3, false));
    }
    if (start !== undefined && node.type === 'element' && node.name === 'script') {
      result.push(...scriptReferences(node, text, start));
    }
    if ('children' in node) node.children.forEach(visit);
  }
  visit(ast);
  return result;
}

export function importsIn(text: string, file: string): ImportEdit[] {
  return moduleReferencesIn(text, file).flatMap(({ start, end, value, attribute }) =>
    value !== undefined && !attribute ? [{ start, end, value }] : [],
  );
}

function exactFile(path: string, project: string) {
  if (!ts.sys.fileExists(path)) return false;
  const localPath = relative(project, path);
  if (localPath.startsWith('..')) return true;
  const components = localPath.split(sep);
  return components.every((component, index) => {
    const parent = join(project, ...components.slice(0, index));
    return readdirSync(parent).includes(component);
  });
}

export function moduleResolution(
  value: string,
  file: string,
  options: ts.CompilerOptions,
  project = root,
) {
  if (
    value.startsWith('node:') ||
    virtualModules.has(value) ||
    value.startsWith('https:')
  )
    return value;
  const result = ts.resolveModuleName(value, file, options, ts.sys).resolvedModule
    ?.resolvedFileName;
  const local = value.startsWith('.') || value.startsWith('@/') || isAbsolute(value);
  if (!local) return result;
  if (result && exactFile(result, project)) return result;
  const explicit = value.startsWith('@/')
    ? join(project, 'src', value.slice(2))
    : resolve(dirname(file), value);
  return exactFile(explicit, project) ? explicit : undefined;
}

export function canonicalSpecifier(
  specifier: string,
  file: string,
  options: ts.CompilerOptions,
) {
  const match = /[?#]/.exec(specifier);
  const value = match ? specifier.slice(0, match.index) : specifier;
  const suffix = specifier.slice(value.length);
  const target = moduleResolution(value, file, options);
  if (!target) throw new Error(`Unresolved or incorrectly cased import: ${specifier}`);
  if (!value.startsWith('.') && !value.startsWith('@/')) return specifier;
  if (value.includes('\\'))
    throw new Error(`Use forward slashes in imports: ${specifier}`);
  const sourceTarget = posix(relative(source, target));
  const sourceFile = posix(relative(source, file));
  const nearby = posix(relative(dirname(file), target));
  const inSource = !sourceTarget.startsWith('../') && !sourceTarget.startsWith('/');
  const crossOwner = owner(sourceTarget) !== owner(sourceFile);
  const keepExtension = Boolean(extname(value)) || !/\.[cm]?[jt]sx?$/.test(target);
  const spelling =
    inSource && (crossOwner || nearby.startsWith('../../'))
      ? `@/${sourceTarget}`
      : nearby.startsWith('.')
        ? nearby
        : `./${nearby}`;
  // Retain explicit JS specifiers that TypeScript resolved to a source TS file.
  const extension = extname(value);
  const stem = spelling.slice(0, -extname(spelling).length);
  const canonical =
    keepExtension && extension ? stem + extension : keepExtension ? spelling : stem;
  if (moduleResolution(canonical, file, options) !== target)
    throw new Error(`Import rewrite changes resolution: ${specifier}`);
  return canonical + suffix;
}

export function readCompilerOptions(project: string) {
  const config = ts.getParsedCommandLineOfConfigFile(
    join(project, 'tsconfig.json'),
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (issue) => {
        throw new Error(ts.flattenDiagnosticMessageText(issue.messageText, '\n'));
      },
    },
  );
  if (!config) throw new Error('Unable to read TypeScript configuration.');
  return config.options;
}

export async function normalize(
  mode: '--preview' | '--fix' | '--check',
  files?: string[],
) {
  const options = readCompilerOptions(root);
  let changed = 0;
  for (const file of files ?? (await walk(root))) {
    const input = await readFile(file, 'utf8');
    let output = input;
    const edits = importsIn(input, file).sort((a, b) => b.start - a.start);
    for (const edit of edits) {
      const canonical = canonicalSpecifier(edit.value, file, options);
      if (canonical === edit.value) continue;
      output = output.slice(0, edit.start) + canonical + output.slice(edit.end);
      console.log(`${posix(relative(root, file))}: ${edit.value} → ${canonical}`);
    }
    if (input === output) continue;
    changed++;
    if (mode === '--fix') await writeFile(file, output);
  }
  if (mode === '--check' && changed > 0)
    throw new Error(`Found noncanonical imports in ${changed} files.`);
  return changed;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2];
  if (mode !== '--preview' && mode !== '--fix' && mode !== '--check')
    throw new Error('Use --preview, --fix or --check.');
  await normalize(mode);
}

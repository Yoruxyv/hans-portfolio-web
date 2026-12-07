import { readdirSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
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

async function walk(dir: string): Promise<string[]> {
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

function literals(text: string, file: string, offset: number): ImportEdit[] {
  const edits: ImportEdit[] = [];
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  function visit(node: ts.Node) {
    let literal: ts.Node | undefined;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node))
      literal = node.moduleSpecifier;
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    )
      literal = node.arguments[0];
    if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    )
      literal = node.moduleReference.expression;
    if (literal && ts.isStringLiteralLike(literal)) {
      edits.push({
        start: offset + literal.getStart(tree) + 1,
        end: offset + literal.end - 1,
        value: literal.text,
      });
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return edits;
}

export function importsIn(text: string, file: string): ImportEdit[] {
  if (extname(file) !== '.astro') return literals(text, file, 0);
  const { ast } = parse(text, { position: true });
  const result: ImportEdit[] = [];
  const bytes = Buffer.from(text);
  function visit(node: AstroNode) {
    const offset = node.position?.start.offset;
    const start =
      offset === undefined ? undefined : bytes.subarray(0, offset).toString().length;
    if (start !== undefined && node.type === 'frontmatter') {
      result.push(...literals(node.value, 'frontmatter.ts', start + 3));
    }
    if (start !== undefined && node.type === 'element' && node.name === 'script') {
      for (const child of node.children) {
        if (child.type !== 'text' || !child.value) continue;
        const contentStart = text.indexOf(child.value, start);
        if (contentStart >= 0)
          result.push(...literals(child.value, 'script.ts', contentStart));
      }
    }
    if ('children' in node) node.children.forEach(visit);
  }
  visit(ast);
  return result;
}

function exactFile(path: string) {
  if (!ts.sys.fileExists(path)) return false;
  const project = relative(root, path);
  if (project.startsWith('..')) return true;
  const components = project.split(sep);
  return components.every((component, index) => {
    const parent = join(root, ...components.slice(0, index));
    return readdirSync(parent).includes(component);
  });
}

function moduleResolution(value: string, file: string, options: ts.CompilerOptions) {
  if (
    value.startsWith('node:') ||
    virtualModules.has(value) ||
    value.startsWith('https:')
  )
    return value;
  const result = ts.resolveModuleName(value, file, options, ts.sys).resolvedModule
    ?.resolvedFileName;
  const local = value.startsWith('.') || value.startsWith('@/');
  if (!local) return result;
  if (result && exactFile(result)) return result;
  const explicit = value.startsWith('@/')
    ? join(source, value.slice(2))
    : resolve(dirname(file), value);
  return exactFile(explicit) ? explicit : undefined;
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

export async function normalize(
  mode: '--preview' | '--fix' | '--check',
  files?: string[],
) {
  const config = ts.getParsedCommandLineOfConfigFile(
    join(root, 'tsconfig.json'),
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (issue) => {
        throw new Error(ts.flattenDiagnosticMessageText(issue.messageText, '\n'));
      },
    },
  );
  if (!config) throw new Error('Unable to read TypeScript configuration.');
  let changed = 0;
  for (const file of files ?? (await walk(root))) {
    const input = await readFile(file, 'utf8');
    let output = input;
    const edits = importsIn(input, file).sort((a, b) => b.start - a.start);
    for (const edit of edits) {
      const canonical = canonicalSpecifier(edit.value, file, config.options);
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

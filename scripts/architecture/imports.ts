// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { readdirSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from '@astrojs/compiler/sync';
import type { Node as AstroNode } from '@astrojs/compiler/types';
import ts from 'typescript';

const root = fileURLToPath(new URL('../../', import.meta.url));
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
const owner = (value: string) =>
  value.startsWith('sky/')
    ? value.split('/').slice(0, 2).join('/')
    : value.split('/')[0];

/** Collect candidate source paths recursively while skipping ignored directories. */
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
  dynamic?: boolean;
};

type SyntaxReference = {
  literal: ts.Node | undefined;
  typeOnly: boolean;
};

// Verbatim module syntax preserves the side effect of named-list type specifiers.
function declarationReference(node: ts.Node): SyntaxReference | undefined {
  if (ts.isImportDeclaration(node)) {
    return {
      literal: node.moduleSpecifier,
      typeOnly: node.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword,
    };
  }
  if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
    return { literal: node.moduleSpecifier, typeOnly: node.isTypeOnly };
  }
  return undefined;
}

function typescriptReference(node: ts.Node): SyntaxReference | undefined {
  if (
    ts.isImportEqualsDeclaration(node) &&
    ts.isExternalModuleReference(node.moduleReference)
  ) {
    return { literal: node.moduleReference.expression, typeOnly: node.isTypeOnly };
  }
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
    return { literal: node.argument.literal, typeOnly: true };
  }
  return undefined;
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
        dynamic:
          ts.isCallExpression(node) &&
          node.expression.kind === ts.SyntaxKind.ImportKeyword,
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

  function recordCall(node: ts.CallExpression) {
    if (!isModuleCall(node.expression)) return;
    const literal = ts.isPropertyAccessExpression(node.expression)
      ? undefined
      : node.arguments[0];
    record(node, literal, false);
  }

  function visit(node: ts.Node) {
    const declaration = declarationReference(node) ?? typescriptReference(node);
    if (declaration) record(node, declaration.literal, declaration.typeOnly);
    if (ts.isCallExpression(node)) recordCall(node);
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return references;
}

type AstroElement = Extract<AstroNode, { type: 'element' }>;

function scriptMime(node: AstroElement) {
  const type = node.attributes.find((item) => item.name === 'type');
  if (type?.kind !== 'quoted') return '';
  return type.value.split(';', 1)[0]?.trim().toLowerCase() ?? '';
}

function scriptSource(node: AstroElement, start: number): Reference | undefined {
  const src = node.attributes.find((item) => item.name === 'src');
  if (!src) return undefined;
  return {
    start,
    end: start,
    ...(src.kind === 'quoted' ? { value: src.value } : {}),
    client: true,
    typeOnly: false,
    attribute: true,
  };
}

function scriptBodyReferences(child: AstroNode, text: string, start: number) {
  if (child.type !== 'text' || !child.value) return [];
  const codeStart = text.indexOf(child.value, start);
  return codeStart < 0
    ? []
    : syntaxReferences(child.value, 'script.ts', codeStart, true);
}

function scriptReferences(node: AstroElement, text: string, start: number) {
  const mime = scriptMime(node);
  if (mime === 'importmap')
    return [{ start, end: start, client: true, typeOnly: false }];
  if (/^(?:application\/((?:ld\+)?json)|text\/plain|speculationrules)$/.test(mime))
    return [];

  const source = scriptSource(node, start);
  return source
    ? [source]
    : node.children.flatMap((child) => scriptBodyReferences(child, text, start));
}

function astroNodeReferences(node: AstroNode, text: string, bytes: Buffer) {
  const offset = node.position?.start.offset;
  if (offset === undefined) return [];
  // Astro positions count bytes, while TypeScript and string slicing use UTF-16.
  const start = bytes.subarray(0, offset).toString().length;
  if (node.type === 'frontmatter')
    return syntaxReferences(node.value, 'frontmatter.ts', start + 3, false);
  if (node.type === 'element' && node.name === 'script')
    return scriptReferences(node, text, start);
  return [];
}

/** Parse source text using its filename to distinguish Astro and script syntax. */
export function moduleReferencesIn(text: string, file: string): Reference[] {
  if (extname(file) !== '.astro') return syntaxReferences(text, file, 0, false);
  const { ast } = parse(text, { position: true });
  const result: Reference[] = [];
  const bytes = Buffer.from(text);
  function visit(node: AstroNode) {
    result.push(...astroNodeReferences(node, text, bytes));
    if ('children' in node) node.children.forEach(visit);
  }
  visit(ast);
  return result;
}

/** Extract module specifiers from the supplied source using its file format. */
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

function explicitPath(value: string, file: string, project: string) {
  return value.startsWith('@/')
    ? join(project, 'src', value.slice(2))
    : resolve(dirname(file), value);
}

/**
 * Resolve from the importing file and require exact local path casing.
 * Unresolved local references return undefined even on case-insensitive hosts.
 */
export function moduleResolution(
  value: string,
  file: string,
  options: ts.CompilerOptions,
  project = root,
) {
  if (/^(?:node|https):/.test(value) || virtualModules.has(value)) return value;
  const result = ts.resolveModuleName(value, file, options, ts.sys).resolvedModule
    ?.resolvedFileName;
  if (!/^(?:\.|@\/)/.test(value) && !isAbsolute(value)) return result;
  if (result && exactFile(result, project)) return result;
  const explicit = explicitPath(value, file, project);
  return exactFile(explicit, project) ? explicit : undefined;
}

/**
 * Strip the resource suffix for lookup while retaining the original import for rewriting.
 */
export function withoutSpecifierSuffix(specifier: string) {
  const match = /[?#]/.exec(specifier.slice(1));
  return match ? specifier.slice(0, match.index + 1) : specifier;
}

/**
 * Preserve resource suffixes while choosing the canonical import spelling.
 * @throws If a target cannot be resolved or the rewrite changes its identity.
 */
export function canonicalSpecifier(
  specifier: string,
  file: string,
  options: ts.CompilerOptions,
) {
  const value = withoutSpecifierSuffix(specifier);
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
  const spelling =
    inSource && (crossOwner || nearby.startsWith('../../'))
      ? `@/${sourceTarget}`
      : nearby.startsWith('.')
        ? nearby
        : `./${nearby}`;
  // Retain explicit code extensions. Dotted names such as contact.browser have no code extension.
  const codeExtension = /\.[cm]?[jt]sx?$/;
  const extension = extname(value);
  const canonical = codeExtension.test(target)
    ? spelling.slice(0, -extname(spelling).length) +
      (codeExtension.test(extension) ? extension : '')
    : spelling;
  if (moduleResolution(canonical, file, options) !== target)
    throw new Error(`Import rewrite changes resolution: ${specifier}`);
  return canonical + suffix;
}

/**
 * Load TypeScript resolution settings from the supplied project root or fail on configuration errors.
 */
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

/**
 * Compare authored imports against the configured project resolution.
 * @param mode - Only --fix writes. Check mode rejects outstanding rewrites.
 * @returns The count of changed files on successful completion.
 */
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

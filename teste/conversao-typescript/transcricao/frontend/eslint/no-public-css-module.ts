import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicRoot = path.join(frontendRoot, 'public');

function cssFilesExposedByPublic() {
  const files = new Set();
  const visitedDirectories = new Set();

  function walk(directory: string) {
    let realDirectory;
    try {
      realDirectory = fs.realpathSync.native(directory);
    } catch {
      return;
    }

    if (visitedDirectories.has(realDirectory)) return;
    visitedDirectories.add(realDirectory);

    let entries;
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const entryPath = path.join(directory, entry.name);
      let stats;
      try {
        stats = fs.statSync(entryPath);
      } catch {
        continue;
      }

      if (stats.isDirectory()) {
        walk(entryPath);
      } else if (stats.isFile() && entry.name.toLowerCase().endsWith('.css')) {
        try {
          files.add(fs.realpathSync.native(entryPath));
        } catch {
          // Ignore files that disappear while ESLint is scanning.
        }
      }
    }
  }

  walk(publicRoot);
  return files;
}

const publicCssFiles = cssFilesExposedByPublic();

function cssPathFromSpecifier(specifier: unknown, filename: string) {
  if (typeof specifier !== 'string' || /^(?:[a-z]+:|\/\/|#)/i.test(specifier)) {
    return null;
  }

  const [pathname, query = ''] = specifier.split('?', 2);
  if (!pathname.toLowerCase().endsWith('.css') || /(?:^|&)(?:url|inline|raw)(?:&|$)/.test(query)) {
    return null;
  }

  const candidates = path.isAbsolute(pathname)
    ? [path.join(publicRoot, pathname.slice(1)), path.join(frontendRoot, pathname.slice(1))]
    : [path.resolve(path.dirname(filename), pathname)];

  for (const candidate of candidates) {
    try {
      const realCandidate = fs.realpathSync.native(candidate);
      if (publicCssFiles.has(realCandidate)) return realCandidate;
    } catch {
      // An unresolved import is handled by the bundler or another lint rule.
    }
  }

  return null;
}

const rule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'prevent importing a stylesheet as a JavaScript module when Vite also exposes it through public/',
    },
    messages: {
      publicCssModule:
        'This stylesheet is also exposed through public/. Load it with a <link rel="stylesheet"> or use an explicit ?url, ?inline, or ?raw import.',
    },
    schema: [],
  },
  create(context: { filename: string; report: (arg0: { node: unknown; messageId: string; }) => void; }) {
    const filename = context.filename;

    function check(source: { value?: unknown } | null | undefined) {
      const specifier = source?.value;
      if (cssPathFromSpecifier(specifier, filename)) {
        context.report({ node: source, messageId: 'publicCssModule' });
      }
    }

    return {
      ImportDeclaration(node: { source: { value?: unknown } }) {
        check(node.source);
      },
      ExportNamedDeclaration(node: { source: { value?: unknown } | null }) {
        check(node.source);
      },
      ExportAllDeclaration(node: { source: { value?: unknown } }) {
        check(node.source);
      },
      ImportExpression(node: { source: { value?: unknown } }) {
        check(node.source);
      },
      CallExpression(node: { callee: { type: string }; arguments: ({ value?: unknown } | null)[]; }) {
        if (node.callee.type === 'Import') check(node.arguments[0]);
      },
    };
  },
};

export default rule;

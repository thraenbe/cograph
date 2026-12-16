// tsJsAnalyzer.js — the analyzer core shared by analyze_ts.js and analyze_js.js.
'use strict';

const path = require('path');
const { createNarrower, withStats, resolveThisCall, nearestConstructors } = require('./narrowCalls.js');
// Bare specifier so esbuild can inline it into the packaged bundle (dev runs
// resolve it from the repo's node_modules via normal module resolution).
const ts   = require('typescript');

const { collectSourceFiles, explicitFileList } = require('./sourceFiles.js');
const { isSfcPath, ownsSfc, readAnalyzerSource } = require('./sfcScript.js');

// ScriptKind of a .vue/.svelte script block, by its `lang` (sfcScript.js).
const SFC_SCRIPT_KINDS = { ts: ts.ScriptKind.TS, tsx: ts.ScriptKind.TSX, js: ts.ScriptKind.JS };

/**
 * A file this analyzer parses: one of its own extensions, or a .vue/.svelte
 * component it owns (`lang="ts"`/`"tsx"` → TypeScript, other JS → JavaScript).
 */
function isAnalyzedFile(file, options) {
  if (isSfcPath(file)) return ownsSfc(file, options.sfcAnalyzer);
  return options.isSourceFile(file);
}

function collectFiles(root, options) {
  return collectSourceFiles(root, (file) => isAnalyzedFile(file, options));
}

function getLine(sourceFile, node) {
  return ts.getLineAndCharacterOfPosition(sourceFile, node.getStart(sourceFile)).line + 1;
}

/** The 1-based line of a node's last character: where a function ends, not where the next one starts. */
function getEndLine(sourceFile, node) {
  return ts.getLineAndCharacterOfPosition(sourceFile, node.getEnd()).line + 1;
}

// Listed files this run could not use, over both passes: they are missing from the graph, and the run says so.
const notParsed = new Set();

/**
 * Parses `filepath`, or null when it is unreadable or a component this analyzer
 * does not own. A component is parsed as its virtual source (sfcScript.js): the
 * file's own line count with everything outside the script blocks blanked.
 */
function parse(filepath, options) {
  const read = readAnalyzerSource(filepath, options.sfcAnalyzer);
  if (!read) return null;
  const scriptKind = read.lang ? SFC_SCRIPT_KINDS[read.lang] : options.scriptKind;
  return ts.createSourceFile(filepath, read.source, ts.ScriptTarget.Latest, true, scriptKind);
}

function classInfo(classNode, sourceFile) {
  const info = { className: classNode.name?.text ?? '(anonymous)' };
  const classImplements = [];
  for (const clause of classNode.heritageClauses ?? []) {
    if (clause.token === ts.SyntaxKind.ExtendsKeyword && clause.types.length) {
      info.classExtends = clause.types[0].expression.getText(sourceFile);
    } else if (clause.token === ts.SyntaxKind.ImplementsKeyword) {
      for (const t of clause.types) {
        classImplements.push(t.expression.getText(sourceFile));
      }
    }
  }
  if (classImplements.length) info.classImplements = classImplements;
  return info;
}

function collectDefinitions(files, options) {
  const language = options.language;
  const definitions = {};
  for (const filepath of files) {
    let sourceFile;
    try {
      sourceFile = parse(filepath, options);
    } catch { notParsed.add(filepath); continue; }
    if (!sourceFile) { notParsed.add(filepath); continue; }

    function visit(node) {
      try {
        if (ts.isFunctionDeclaration(node) && node.name) {
          const name = node.name.text;
          const line = getLine(sourceFile, node);
          const id = `${filepath}::${name}::${line}`;
          definitions[id] = { id, name, file: filepath, line, endLine: getEndLine(sourceFile, node), language };
        } else if (ts.isMethodDeclaration(node) && ts.isClassDeclaration(node.parent) && node.name) {
          const name = node.name.getText(sourceFile);
          const line = getLine(sourceFile, node);
          const id = `${filepath}::${name}::${line}`;
          definitions[id] = { id, name, file: filepath, line, endLine: getEndLine(sourceFile, node), language,
                              ...classInfo(node.parent, sourceFile) };
        } else if (ts.isConstructorDeclaration(node) && ts.isClassDeclaration(node.parent)) {
          const line = getLine(sourceFile, node);
          const id = `${filepath}::constructor::${line}`;
          definitions[id] = { id, name: 'constructor', file: filepath, line, endLine: getEndLine(sourceFile, node), language,
                              ...classInfo(node.parent, sourceFile) };
        } else if ((ts.isGetAccessorDeclaration(node) || ts.isSetAccessorDeclaration(node))
                   && ts.isClassDeclaration(node.parent) && node.name) {
          const prefix = ts.isGetAccessorDeclaration(node) ? 'get ' : 'set ';
          const name = prefix + node.name.getText(sourceFile);
          const line = getLine(sourceFile, node);
          const id = `${filepath}::${name}::${line}`;
          definitions[id] = { id, name, file: filepath, line, endLine: getEndLine(sourceFile, node), language,
                              ...classInfo(node.parent, sourceFile) };
        } else if (ts.isVariableStatement(node)) {
          for (const decl of node.declarationList.declarations) {
            if (ts.isIdentifier(decl.name) && decl.initializer &&
                (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer))) {
              const name = decl.name.text;
              const line = getLine(sourceFile, decl);
              const id = `${filepath}::${name}::${line}`;
              // The statement, so `};` closes it: a one-line arrow ends on its own line.
              definitions[id] = { id, name, file: filepath, line, endLine: getEndLine(sourceFile, node), language };
            }
          }
        }
      } catch { /* skip malformed nodes */ }
      ts.forEachChild(node, visit);
    }
    try { visit(sourceFile); } catch { notParsed.add(filepath); continue; }
  }
  return definitions;
}

/**
 * Collects ESM import bindings and, when options.cjsRequire is set, CommonJS
 * require() bindings. Returns a map of local name -> package/module specifier.
 */
function collectImportMap(sourceFile, options) {
  const importMap = Object.create(null);

  ts.forEachChild(sourceFile, node => {
    // ESM: import React from 'react' / import * as fs from 'fs' / import { x } from 'pkg'
    if (ts.isImportDeclaration(node)) {
      try {
        const spec = node.moduleSpecifier.text;
        if (spec.startsWith('.')) return;
        const clause = node.importClause;
        if (!clause) return;
        if (clause.name) {
          importMap[clause.name.text] = spec;
        }
        if (clause.namedBindings) {
          if (ts.isNamespaceImport(clause.namedBindings)) {
            importMap[clause.namedBindings.name.text] = spec;
          } else if (ts.isNamedImports(clause.namedBindings)) {
            for (const element of clause.namedBindings.elements) {
              importMap[element.name.text] = spec;
            }
          }
        }
      } catch { /* skip malformed */ }
      return;
    }

    // CJS: const x = require('pkg')  /  const { a, b } = require('pkg')
    if (options.cjsRequire && ts.isVariableStatement(node)) {
      try {
        for (const decl of node.declarationList.declarations) {
          if (!decl.initializer) continue;
          // Unwrap: require('pkg') or require('pkg').something
          let call = decl.initializer;
          if (ts.isPropertyAccessExpression(call)) call = call.expression;
          if (!ts.isCallExpression(call)) continue;
          const expr = call.expression;
          if (!ts.isIdentifier(expr) || expr.text !== 'require') continue;
          if (call.arguments.length < 1) continue;
          const arg = call.arguments[0];
          if (!ts.isStringLiteral(arg)) continue;
          const spec = arg.text;
          if (spec.startsWith('.')) continue;

          if (ts.isIdentifier(decl.name)) {
            // const x = require('pkg')
            importMap[decl.name.text] = spec;
          } else if (ts.isObjectBindingPattern(decl.name)) {
            // const { a, b } = require('pkg')
            for (const element of decl.name.elements) {
              if (ts.isIdentifier(element.name)) {
                importMap[element.name.text] = spec;
              }
            }
          }
        }
      } catch { /* skip malformed */ }
    }
  });

  return importMap;
}

const TS_SOURCE_EXTENSIONS = new Map([
  ['.mjs', ['.mts']], ['.cjs', ['.cts']], ['.js', ['.ts', '.tsx']],
]);

/** Resolve emitted extensions within the analyzed file set, even for source-only PR trees. */
function collectRelativeImports(sourceFile, filesByPath) {
  const bindings = new Map();
  if (!filesByPath) return bindings;

  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
    const clause = statement.importClause;
    if (!clause || clause.isTypeOnly) continue;
    const spec = statement.moduleSpecifier.text;
    if (!spec.startsWith('./') && !spec.startsWith('../')) continue;
    const ext = path.extname(spec);
    const sourceExtensions = TS_SOURCE_EXTENSIONS.get(ext);
    if (!sourceExtensions) continue;
    const stem = path.resolve(path.dirname(sourceFile.fileName), spec.slice(0, -ext.length));
    const file = sourceExtensions.map(suffix => filesByPath.get(stem + suffix)).find(Boolean);
    if (!file) continue;

    if (clause.name) bindings.set(clause.name.text, { file, name: 'default' });
    const named = clause.namedBindings;
    if (!named) continue;
    if (ts.isNamespaceImport(named)) {
      bindings.set(named.name.text, { file, name: null });
    } else {
      for (const element of named.elements) {
        if (!element.isTypeOnly) {
          bindings.set(element.name.text, { file, name: (element.propertyName ?? element.name).text });
        }
      }
    }
  }
  return bindings;
}

/** Local names exported under a different name. Re-exports from other modules are not followed. */
function exportAliases(file, options) {
  const aliases = new Map();
  for (const statement of parse(file, options)?.statements ?? []) {
    if (ts.isFunctionDeclaration(statement) && statement.name &&
        statement.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.DefaultKeyword)) {
      aliases.set('default', statement.name.text);
    } else if (ts.isExportAssignment(statement) && !statement.isExportEquals && ts.isIdentifier(statement.expression)) {
      aliases.set('default', statement.expression.text);
    } else if (ts.isExportDeclaration(statement) && !statement.isTypeOnly && !statement.moduleSpecifier &&
               statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      for (const element of statement.exportClause.elements) {
        if (!element.isTypeOnly && element.propertyName) aliases.set(element.name.text, element.propertyName.text);
      }
    }
  }
  return aliases;
}

/**
 * Names bound inside a function: its parameters and those of nested functions, and
 * its variable declarations (binding patterns included). Scope-blind on purpose: it
 * only ever removes a `new X()` edge, so a name bound anywhere in the caller wins.
 */
function boundNames(funcNode) {
  const names = new Set();
  const addBinding = (name) => {
    if (ts.isIdentifier(name)) { names.add(name.text); return; }
    for (const el of name.elements ?? []) { if (!ts.isOmittedExpression(el)) addBinding(el.name); }
  };
  (function walk(node) {
    if (ts.isParameter(node) || ts.isVariableDeclaration(node)) addBinding(node.name);
    ts.forEachChild(node, walk);
  })(funcNode);
  return names;
}

/**
 * N7: names a function binds to a value, so a bare call of one calls that value, not a workspace
 * function of the same name. Parameters (destructured too) and variables, except a variable that
 * holds an arrow or function expression: that is a definition of its own and resolves by name.
 */
function localValues(funcNode) {
  const names = new Set();
  const addBinding = (name) => {
    if (ts.isIdentifier(name)) { names.add(name.text); return; }
    for (const el of name.elements ?? []) { if (!ts.isOmittedExpression(el)) addBinding(el.name); }
  };
  (function walk(node) {
    if (ts.isParameter(node)) addBinding(node.name);
    else if (ts.isVariableDeclaration(node)) {
      const fn = node.initializer && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer));
      if (!(fn && ts.isIdentifier(node.name))) addBinding(node.name);
    }
    ts.forEachChild(node, walk);
  })(funcNode);
  return names;
}

function collectCalls(files, definitions, root, options) {
  const language = options.language;
  // D6: a name with more than 8 definitions is narrowed (file → directory →
  // top-level package) or dropped instead of linked to all of them (narrowCalls.js).
  const narrower = createNarrower((id) => definitions[id] && definitions[id].file, root);
  const nameToIds = Object.create(null);
  for (const [qid, defn] of Object.entries(definitions)) {
    if (!nameToIds[defn.name]) nameToIds[defn.name] = [];
    nameToIds[defn.name].push(qid);
  }
  const filesByPath = language === 'typescript' ? new Map(files.map(file => [path.resolve(file), file])) : null;
  const aliasesByFile = new Map();

  function importedTargets(binding, name) {
    const direct = (nameToIds[name] ?? []).filter(id => definitions[id].file === binding.file);
    if (direct.length) return direct;
    if (!aliasesByFile.has(binding.file)) aliasesByFile.set(binding.file, exportAliases(binding.file, options));
    const localName = aliasesByFile.get(binding.file).get(name);
    return localName ? (nameToIds[localName] ?? []).filter(id => definitions[id].file === binding.file) : [];
  }

  const edges = [];
  const seenEdges = new Set();
  const libraryNodes = new Map();

  /**
   * Constructor edges. `new X(…)` runs X's declared constructor; `super(…)` inside a
   * constructor runs the base class's. A class without one runs its base's (implicit
   * constructor), so both take the nearest declared constructor up the `extends` chain,
   * narrowed like a bare call (D6). No edge for `new a.X()`, `new (f())()`, a base named
   * by an expression (`extends mix(A)`) or a class outside the workspace.
   */
  function constructorTargets(node, callerId, callerFile, localNames) {
    let className = null;
    if (ts.isNewExpression(node)) {
      // `new Ctor()` on a parameter or local variable (`function make(Class) { new Class() }`)
      // is a value, not the workspace class of that name.
      if (ts.isIdentifier(node.expression) && !localNames().has(node.expression.text)) {
        className = node.expression.text;
      }
    } else if (node.expression.kind === ts.SyntaxKind.SuperKeyword) {
      const base = definitions[callerId].classExtends;
      if (base && /^[A-Za-z_$][\w$]*$/.test(base)) className = base;
    }
    if (!className) return [];
    const ctors = nearestConstructors(className, nameToIds.constructor, definitions);
    return ctors.length ? narrower.narrow(ctors, callerFile) : [];
  }

  for (const filepath of files) {
    let sourceFile;
    try {
      sourceFile = parse(filepath, options);
    } catch { notParsed.add(filepath); continue; }
    if (!sourceFile) { notParsed.add(filepath); continue; }

    const importMap = collectImportMap(sourceFile, options);
    const relativeImports = collectRelativeImports(sourceFile, filesByPath);

    function visitFunc(funcNode, callerId) {
      let locals = null;
      const localNames = () => (locals ??= boundNames(funcNode));
      let values = null;
      const valueNames = () => (values ??= localValues(funcNode));
      ts.forEachChild(funcNode, function walkCalls(node) {
        try {
          if (ts.isNewExpression(node) ||
              (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.SuperKeyword)) {
            // Static edges, unlike dynamic dispatch such as `discount.apply()`.
            for (const calleeId of constructorTargets(node, callerId, filepath, localNames)) {
              const key = `${callerId}|${calleeId}`;
              if (!seenEdges.has(key) && callerId !== calleeId) {
                seenEdges.add(key);
                edges.push({ source: callerId, target: calleeId });
              }
            }
          } else if (ts.isCallExpression(node)) {
            const callee = node.expression;
            let calleeName = null;
            let viaThis = false;
            let imported = null;
            if (ts.isIdentifier(callee)) {
              // N7: `priceOf(i)` where priceOf is a parameter or a local value calls that value.
              calleeName = valueNames().has(callee.text) ? null : callee.text;
              if (calleeName) imported = relativeImports.get(calleeName);
            } else if (ts.isPropertyAccessExpression(callee) &&
                       callee.expression.kind === ts.SyntaxKind.ThisKeyword) {
              // `this` is a ThisKeyword token, never an Identifier.
              calleeName = callee.name.text;
              viaThis = true;
            } else if (relativeImports.size && ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression)) {
              const binding = relativeImports.get(callee.expression.text);
              if (binding?.name === null && !valueNames().has(callee.expression.text)) {
                imported = binding;
                calleeName = callee.name.text;
              }
            }
            if (calleeName && (imported || nameToIds[calleeName])) {
              const targets = imported ? importedTargets(imported, imported.name ?? calleeName)
                : viaThis ? resolveThisCall(nameToIds[calleeName], definitions[callerId], definitions, narrower.narrow, filepath)
                  : narrower.narrow(nameToIds[calleeName], filepath);
              for (const calleeId of targets) {
                const key = `${callerId}|${calleeId}`;
                if (!seenEdges.has(key) && callerId !== calleeId) {
                  seenEdges.add(key);
                  edges.push({ source: callerId, target: calleeId });
                }
              }
            }
            // Library call detection
            if (ts.isIdentifier(callee)) {
              const name = callee.text;
              if (importMap[name] && !nameToIds[name]) {
                const libName = importMap[name];
                const libId = `library::${libName}::${name}`;
                if (!libraryNodes.has(libId)) {
                  libraryNodes.set(libId, { id: libId, name, file: null, line: 0, isLibrary: true, libraryName: libName, language });
                }
                const key = `${callerId}|${libId}`;
                if (!seenEdges.has(key)) {
                  seenEdges.add(key);
                  edges.push({ source: callerId, target: libId, isLibraryEdge: true });
                }
              }
            } else if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression)) {
              const objName = callee.expression.text;
              if (importMap[objName] && !nameToIds[objName]) {
                const libName = importMap[objName];
                const funcName = callee.name.text;
                const libId = `library::${libName}::${funcName}`;
                if (!libraryNodes.has(libId)) {
                  libraryNodes.set(libId, { id: libId, name: funcName, file: null, line: 0, isLibrary: true, libraryName: libName, language });
                }
                const key = `${callerId}|${libId}`;
                if (!seenEdges.has(key)) {
                  seenEdges.add(key);
                  edges.push({ source: callerId, target: libId, isLibraryEdge: true });
                }
              }
            }
          }
        } catch { /* skip */ }
        ts.forEachChild(node, walkCalls);
      });
    }

    function visit(node) {
      try {
        let callerId = null;
        if (ts.isFunctionDeclaration(node) && node.name) {
          const line = getLine(sourceFile, node);
          callerId = `${filepath}::${node.name.text}::${line}`;
        } else if (ts.isMethodDeclaration(node) && ts.isClassDeclaration(node.parent) && node.name) {
          const line = getLine(sourceFile, node);
          callerId = `${filepath}::${node.name.getText(sourceFile)}::${line}`;
        } else if ((ts.isGetAccessorDeclaration(node) || ts.isSetAccessorDeclaration(node))
                   && ts.isClassDeclaration(node.parent) && node.name) {
          const prefix = ts.isGetAccessorDeclaration(node) ? 'get ' : 'set ';
          const line = getLine(sourceFile, node);
          callerId = `${filepath}::${prefix}${node.name.getText(sourceFile)}::${line}`;
        } else if (ts.isConstructorDeclaration(node) && ts.isClassDeclaration(node.parent)) {
          const line = getLine(sourceFile, node);
          callerId = `${filepath}::constructor::${line}`;
        } else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer &&
                   (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))) {
          const line = getLine(sourceFile, node);
          callerId = `${filepath}::${node.name.text}::${line}`;
        }
        if (callerId && definitions[callerId]) {
          visitFunc(node, callerId);
        }
      } catch { /* skip */ }
      ts.forEachChild(node, visit);
    }
    try { visit(sourceFile); } catch { notParsed.add(filepath); continue; }
  }
  return { edges, libraryNodes: Array.from(libraryNodes.values()), stats: narrower.stats };
}

function main(options) {
  if (process.argv.length < 3) {
    process.stderr.write(`Usage: ${options.scriptName} <workspace_root> [--files <listpath>]\n`);
    process.exit(1);
  }
  const root = process.argv[2];
  const files = explicitFileList((file) => isAnalyzedFile(file, options)) ?? collectFiles(root, options);
  const definitions = collectDefinitions(files, options);
  const { edges, libraryNodes, stats } = collectCalls(files, definitions, root, options);
  const nodes = [...Object.values(definitions), ...libraryNodes];
  require('./graphOutput.js').writeGraph(withStats({ nodes, edges, files }, stats, notParsed.size));
}

module.exports = { isAnalyzedFile, collectFiles, collectDefinitions, collectCalls, main };

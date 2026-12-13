/**
 * Undefined-identifier check for the client bundle.
 *
 * React reports a component reaching for a name it cannot see as a white screen
 * (`ReferenceError: call is not defined`). We shipped that class of bug five
 * times, so this parses the real AST and resolves every identifier against its
 * scope chain — parameters, var/let/const/function/class declarations, imports
 * and catch bindings — plus the browser globals a renderer may use.
 *
 * Declarations are collected per scope before references are resolved, because
 * module-level `const` may appear below the component that uses it.
 *
 * acorn is vendored under scripts/vendor so this runs anywhere with no install.
 *
 * Run: node scripts/check-scope.mjs [file]
 */
import fs from 'node:fs';
import path from 'node:path';
import { parse } from './vendor/acorn.mjs';

const FILE = process.argv[2] ?? path.join('src', 'client.js');
const source = fs.readFileSync(FILE, 'utf8');

const GLOBALS = new Set([
  'window', 'document', 'navigator', 'console', 'location', 'history', 'screen', 'localStorage',
  'sessionStorage', 'fetch', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
  'requestAnimationFrame', 'cancelAnimationFrame', 'queueMicrotask', 'structuredClone',
  'URL', 'URLSearchParams', 'Blob', 'File', 'FileReader', 'FormData', 'Headers', 'Request',
  'Response', 'AbortController', 'atob', 'btoa', 'crypto', 'performance',
  'JSON', 'Math', 'Date', 'Number', 'String', 'Boolean', 'Array', 'Object', 'Set', 'Map',
  'WeakMap', 'WeakSet', 'Promise', 'RegExp', 'Error', 'TypeError', 'RangeError', 'Symbol',
  'BigInt', 'parseInt', 'parseFloat', 'isNaN', 'isFinite', 'encodeURIComponent',
  'decodeURIComponent', 'globalThis', 'undefined', 'NaN', 'Infinity', 'arguments',
  'require', 'module', 'exports', '__dirname', '__filename', 'process', 'Buffer',
  'Intl', 'Reflect', 'Proxy', 'Uint8Array', 'Int8Array', 'Float32Array', 'Float64Array',
  'ArrayBuffer', 'DataView', 'TextEncoder', 'TextDecoder', 'ResizeObserver',
  'IntersectionObserver', 'MutationObserver', 'DOMParser', 'XMLHttpRequest', 'Image',
  'Event', 'CustomEvent', 'KeyboardEvent', 'MouseEvent', 'getComputedStyle', 'alert',
  'confirm', 'prompt', 'print', 'open', 'close', 'name', 'status', 'top', 'self', 'parent',
]);

const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', locations: true });

const patterns = (node, out = []) => {
  if (!node) return out;
  switch (node.type) {
    case 'Identifier':
      out.push(node.name);
      break;
    case 'ObjectPattern':
      for (const property of node.properties) {
        if (property.type === 'RestElement') patterns(property.argument, out);
        else patterns(property.value, out);
      }
      break;
    case 'ArrayPattern':
      for (const element of node.elements) patterns(element, out);
      break;
    case 'AssignmentPattern':
      patterns(node.left, out);
      break;
    case 'RestElement':
      patterns(node.argument, out);
      break;
    default:
      break;
  }
  return out;
};

/** declarations visible in this scope: not inside nested functions */
function collect(node, names) {
  if (!node || typeof node.type !== 'string') return;
  switch (node.type) {
    case 'FunctionDeclaration':
      if (node.id) names.add(node.id.name);
      return; // do not descend: its body is another scope
    case 'FunctionExpression':
    case 'ArrowFunctionExpression':
      return;
    case 'ClassDeclaration':
    case 'ClassExpression':
      if (node.id) names.add(node.id.name);
      return;
    case 'VariableDeclaration':
      for (const declarator of node.declarations) {
        for (const name of patterns(declarator.id)) names.add(name);
      }
      break;
    case 'ImportDeclaration':
      for (const specifier of node.specifiers) names.add(specifier.local.name);
      break;
    case 'CatchClause':
      for (const name of patterns(node.param)) names.add(name);
      break;
    default:
      break;
  }
  for (const key of Object.keys(node)) {
    if (['loc', 'start', 'end', 'id', 'key'].includes(key)) continue;
    const value = node[key];
    if (Array.isArray(value)) {
      for (const item of value) if (item && typeof item.type === 'string') collect(item, names);
    } else if (value && typeof value.type === 'string') {
      collect(value, names);
    }
  }
}

class Scope {
  constructor(parent, names) {
    this.parent = parent;
    this.names = names ?? new Set();
  }

  has(name) {
    for (let scope = this; scope; scope = scope.parent) {
      if (scope.names.has(name)) return true;
    }
    return false;
  }
}

const problems = [];

function walk(node, scope) {
  if (!node || typeof node.type !== 'string') return;

  switch (node.type) {
    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression': {
      const names = new Set();
      for (const param of node.params) for (const name of patterns(param)) names.add(name);
      if (node.body.type === 'BlockStatement') {
        for (const statement of node.body.body) collect(statement, names);
      }
      const inner = new Scope(scope, names);
      for (const param of node.params) walk(param, inner);
      walk(node.body, inner);
      return;
    }
    case 'BlockStatement':
    case 'Program': {
      const names = new Set();
      for (const statement of node.body) collect(statement, names);
      const inner = new Scope(scope, names);
      for (const statement of node.body) walk(statement, inner);
      return;
    }
    case 'Identifier':
      if (!scope.has(node.name) && !GLOBALS.has(node.name)) {
        problems.push(`第 ${node.loc.start.line} 行使用了未定义的标识符 ${node.name}`);
      }
      return;
    case 'MemberExpression':
      walk(node.object, scope);
      if (node.computed) walk(node.property, scope);
      return;
    case 'Property':
      if (node.computed) walk(node.key, scope);
      walk(node.value, scope);
      return;
    case 'MethodDefinition':
    case 'PropertyDefinition':
      if (node.computed) walk(node.key, scope);
      walk(node.value, scope);
      return;
    case 'LabeledStatement':
      walk(node.body, scope);
      return;
    case 'BreakStatement':
    case 'ContinueStatement':
      return;
    default:
      break;
  }

  for (const key of Object.keys(node)) {
    if (['loc', 'start', 'end'].includes(key)) continue;
    const value = node[key];
    if (Array.isArray(value)) {
      for (const item of value) if (item && typeof item.type === 'string') walk(item, scope);
    } else if (value && typeof value.type === 'string') {
      walk(value, scope);
    }
  }
}

walk(ast, new Scope(null));

const unique = [...new Set(problems)];
if (unique.length === 0) {
  console.log(`ok: ${FILE} 解析通过，没有未定义标识符`);
  process.exit(0);
}
console.error(`scope check failed (${unique.length}):`);
for (const problem of unique.slice(0, 40)) console.error('  ' + problem);
process.exit(1);

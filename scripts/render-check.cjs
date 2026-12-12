/**
 * Render the workbench panel outside the app to catch render-time crashes.
 *
 * Runs with the DSH Electron executable as Node (ELECTRON_RUN_AS_NODE=1) so it
 * can resolve React from the installation's node_modules (inside app.asar).
 *
 *   node scripts/render-check.mjs <path-to-react-node_modules>
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const modulesDir = process.argv[2];
if (!modulesDir) {
  console.error('usage: render-check.mjs <node_modules dir containing react>');
  process.exit(2);
}
process.env.NODE_PATH = modulesDir;
require('node:module').Module._initPaths();

function load(spec) {
  try {
    return require(path.join(modulesDir, spec));
  } catch {
    return require(spec);
  }
}

const React = load('react');
const { renderToString } = load(path.join('react-dom', 'server.js'));

const clientPath = path.join(__dirname, '..', 'client.js');
const source = fs.readFileSync(clientPath, 'utf8');

let definition = null;
const headChildren = [];
function fakeElement(tag) {
  return {
    tag,
    setAttribute() {},
    appendChild(child) {
      headChildren.push(child);
    },
    remove() {},
    get textContent() {
      return '';
    },
    set textContent(_value) {},
  };
}
global.window = {
  __ModuleLoader__: {
    load(def) {
      definition = def;
    },
  },
};
global.document = {
  head: { appendChild() {} },
  createElement: fakeElement,
};

vm.runInThisContext(source, { filename: clientPath });

if (!definition) {
  console.error('client.js did not call window.__ModuleLoader__.load');
  process.exit(1);
}

const registered = { main: null, sidebar: null };
const ctx = {
  effect: (run) => {
    const dispose = run();
    return typeof dispose === 'function' ? dispose : () => {};
  },
  slots: {
    inject: (_name, callback) => callback(),
    register: (options, component) => {
      registered[options.key ?? options.id] = component;
      return () => {};
    },
  },
  remote: {},
  uiSession: { adapter: { current: { getSnapshot: () => undefined } } },
};

const mod = definition.factory((name) => require(name));
mod.apply(ctx);

const Panel = registered['lesson-workbench'];
if (typeof Panel !== 'function') {
  console.error('main panel component was not registered');
  process.exit(1);
}

try {
  const html = renderToString(React.createElement(Panel, {}));
  console.log(`OK render, ${html.length} chars`);
  console.log(html.slice(0, 240).replace(/\s+/g, ' '));
} catch (error) {
  console.error('RENDER FAILED:', error && error.stack ? error.stack : error);
  process.exit(1);
}

import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import ts from "typescript";

const root = path.resolve("src");
const layers = ["app", "pages", "features", "entities", "shared"];
const failures = [];

async function walk(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...(await walk(target)));
    else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".d.ts")) result.push(target);
  }
  return result;
}

for (const entry of await readdir(root, { withFileTypes: true })) {
  if (entry.isDirectory() && !layers.includes(entry.name)) {
    failures.push(`src/${entry.name}: 顶层目录不符合项目 FSD 约定`);
  }
}

for (const file of await walk(root)) {
  const sourcePath = path.relative(root, file);
  const source = sourcePath.split(path.sep);
  if (sourcePath === "main.tsx") continue;
  const ast = ts.createSourceFile(file, await readFile(file, "utf8"), ts.ScriptTarget.Latest, true);
  const dependencies = [];
  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    )
      dependencies.push(node.moduleSpecifier.text);
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    )
      dependencies.push(node.arguments[0].text);
    ts.forEachChild(node, visit);
  }
  visit(ast);
  for (const specifier of dependencies) {
    if (!specifier.startsWith("@/") && !specifier.startsWith(".")) continue;
    const targetPath = specifier.startsWith("@/")
      ? path.resolve(root, specifier.slice(2))
      : path.resolve(path.dirname(file), specifier);
    const target = path.relative(root, targetPath).split(path.sep);
    const fromLayer = layers.indexOf(source[0]);
    const toLayer = layers.indexOf(target[0]);
    const sameSlice =
      source[0] === target[0] && (source[1] === target[1] || ["app", "shared"].includes(source[0]));
    if (toLayer < 0 || (!sameSlice && toLayer <= fromLayer)) {
      failures.push(`${sourcePath} → ${specifier}: 只能依赖同切片或更低层`);
      continue;
    }
    if (!sameSlice && ["pages", "features", "entities"].includes(target[0]) && target.length > 2) {
      // 根目录的命名入口（如 demo.ts）是显式公共 API；不允许深入 model/ui 等私有目录。
      const publicEntry =
        target.length === 3 &&
        (await stat(`${targetPath}.ts`)
          .then((info) => info.isFile())
          .catch(() => false));
      if (!publicEntry) failures.push(`${sourcePath} → ${specifier}: 跨切片须经公共入口`);
    }
  }
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log("FSD 边界通过：单向分层、切片隔离、公共入口、无 widgets 层。");
}

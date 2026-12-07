import { getESLintTester } from "./fixtures/eslint";

const tester = getESLintTester();

describe("namespace import", () => {
  it("Can access package-private exports from the same directory", async () => {
    const result = await tester.lintFile(
      "src/namespace-import/sub/useFooInside.ts",
    );
    expect(result).toEqual([]);
  });
  it("Cannot access package-private or private exports through a namespace import", async () => {
    const result = await tester.lintFile("src/namespace-import/useFoo.ts");
    expect(result).toMatchInlineSnapshot(`
      Array [
        Object {
          "column": 32,
          "endColumn": 42,
          "endLine": 3,
          "line": 3,
          "message": "Cannot import a package-private export 'packageVar'",
          "messageId": "package",
          "ruleId": "import-access/jsdoc",
          "severity": 2,
        },
        Object {
          "column": 48,
          "endColumn": 58,
          "endLine": 3,
          "line": 3,
          "message": "Cannot import a private export 'privateVar'",
          "messageId": "private",
          "ruleId": "import-access/jsdoc",
          "severity": 2,
        },
        Object {
          "column": 25,
          "endColumn": 36,
          "endLine": 5,
          "line": 5,
          "message": "Cannot import a package-private export 'PackageType'",
          "messageId": "package",
          "ruleId": "import-access/jsdoc",
          "severity": 2,
        },
      ]
    `);
  });
  it("Checks re-exports accessed through a namespace import", async () => {
    const result = await tester.lintFile("src/namespace-import/useSub2.ts");
    expect(result).toMatchInlineSnapshot(`
      Array [
        Object {
          "column": 34,
          "endColumn": 54,
          "endLine": 3,
          "line": 3,
          "message": "Cannot import a package-private export 'reexportedPackageVar'",
          "messageId": "package",
          "ruleId": "import-access/jsdoc",
          "severity": 2,
        },
      ]
    `);
  });
});

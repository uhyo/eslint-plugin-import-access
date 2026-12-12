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
  it("Checks bracket access, wrapped access and destructuring of a namespace import", async () => {
    const result = await tester.lintFile(
      "src/namespace-import/useFooIndirect.ts",
    );
    expect(result).toEqual([
      {
        column: 17,
        endColumn: 29,
        endLine: 3,
        line: 3,
        message: "Cannot import a package-private export 'packageVar'",
        messageId: "package",
        ruleId: "import-access/jsdoc",
        severity: 2,
      },
      {
        column: 37,
        endColumn: 47,
        endLine: 3,
        line: 3,
        message: "Cannot import a private export 'privateVar'",
        messageId: "private",
        ruleId: "import-access/jsdoc",
        severity: 2,
      },
      {
        column: 69,
        endColumn: 79,
        endLine: 3,
        line: 3,
        message: "Cannot import a package-private export 'packageVar'",
        messageId: "package",
        ruleId: "import-access/jsdoc",
        severity: 2,
      },
      {
        column: 20,
        endColumn: 30,
        endLine: 5,
        line: 5,
        message: "Cannot import a package-private export 'packageVar'",
        messageId: "package",
        ruleId: "import-access/jsdoc",
        severity: 2,
      },
      {
        column: 32,
        endColumn: 42,
        endLine: 5,
        line: 5,
        message: "Cannot import a private export 'privateVar'",
        messageId: "private",
        ruleId: "import-access/jsdoc",
        severity: 2,
      },
    ]);
  });
  it("Checks JSX member access through a namespace import", async () => {
    const result = await tester.lintFile(
      "src/namespace-import/useComponents.tsx",
    );
    expect(result).toEqual([
      {
        column: 54,
        endColumn: 70,
        endLine: 3,
        line: 3,
        message: "Cannot import a package-private export 'PackageComponent'",
        messageId: "package",
        ruleId: "import-access/jsdoc",
        severity: 2,
      },
    ]);
  });
});

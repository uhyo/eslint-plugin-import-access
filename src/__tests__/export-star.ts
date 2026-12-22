import { getESLintTester } from "./fixtures/eslint";

const tester = getESLintTester();

describe("export * from", () => {
  it("Can import through an `export *` marked @public", async () => {
    const result = await tester.lintFile(
      "src/export-star/component/useBff.ts",
      {
        jsdoc: {
          defaultImportability: "package",
        },
      },
    );
    expect(result).toEqual([]);
  });
  it("Can access through an `export *` marked @public with a namespace import", async () => {
    const result = await tester.lintFile(
      "src/export-star/component/useBffNamespace.ts",
      {
        jsdoc: {
          defaultImportability: "package",
        },
      },
    );
    expect(result).toEqual([]);
  });
  it("Can re-export through an `export *` marked @public", async () => {
    const result = await tester.lintFile(
      "src/export-star/component/reexportBff.ts",
      {
        jsdoc: {
          defaultImportability: "package",
        },
      },
    );
    expect(result).toEqual([]);
  });
  it("Can import through a nested `export *` marked @public", async () => {
    const result = await tester.lintFile(
      "src/export-star/component/useNested.ts",
      {
        jsdoc: {
          defaultImportability: "package",
        },
      },
    );
    expect(result).toEqual([]);
  });
  it("Cannot import through an `export *` marked @private", async () => {
    const result = await tester.lintFile(
      "src/export-star/component/usePrivate.ts",
    );
    expect(result).toMatchInlineSnapshot(`
      Array [
        Object {
          "column": 10,
          "endColumn": 25,
          "endLine": 1,
          "line": 1,
          "message": "Cannot import a private export 'privateFunction'",
          "messageId": "private",
          "ruleId": "import-access/jsdoc",
          "severity": 2,
        },
      ]
    `);
  });
  it("Can import through an `export *` marked @package from the package of the re-exporting file", async () => {
    const result = await tester.lintFile("src/export-star/deep/usePackage.ts");
    expect(result).toEqual([]);
  });
  it("Cannot import through an `export *` marked @package from another package", async () => {
    const result = await tester.lintFile(
      "src/export-star/component/usePackage.ts",
    );
    expect(result).toMatchInlineSnapshot(`
      Array [
        Object {
          "column": 10,
          "endColumn": 25,
          "endLine": 1,
          "line": 1,
          "message": "Cannot import a package-private export 'packageFunction'",
          "messageId": "package",
          "ruleId": "import-access/jsdoc",
          "severity": 2,
        },
      ]
    `);
  });
  it("Uses the exported declaration's JSDoc through an `export *` without JSDoc", async () => {
    const result = await tester.lintFile(
      "src/export-star/component/useUntagged.ts",
    );
    expect(result).toMatchInlineSnapshot(`
      Array [
        Object {
          "column": 10,
          "endColumn": 26,
          "endLine": 1,
          "line": 1,
          "message": "Cannot import a package-private export 'untaggedFunction'",
          "messageId": "package",
          "ruleId": "import-access/jsdoc",
          "severity": 2,
        },
      ]
    `);
  });
});

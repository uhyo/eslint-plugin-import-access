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
  it("Does not let a @public `export *` re-export what the re-exporting file cannot import", async () => {
    const result = await tester.lintFile(
      "src/export-star/component/useLaunder.ts",
    );
    expect(result).toMatchInlineSnapshot(`
      Array [
        Object {
          "column": 10,
          "endColumn": 12,
          "endLine": 1,
          "line": 1,
          "message": "Cannot import a package-private export 'pk'",
          "messageId": "package",
          "ruleId": "import-access/jsdoc",
          "severity": 2,
        },
        Object {
          "column": 14,
          "endColumn": 16,
          "endLine": 1,
          "line": 1,
          "message": "Cannot import a private export 'pv'",
          "messageId": "private",
          "ruleId": "import-access/jsdoc",
          "severity": 2,
        },
      ]
    `);
  });
  it("Skips an `export *` in a file matched by excludeSourcePatterns", async () => {
    const result = await tester.lintFile(
      "src/export-star/component/useGen.ts",
      {
        jsdoc: {
          excludeSourcePatterns: ["src/export-star/gen/index.ts"],
        },
      },
    );
    expect(result).toEqual([]);
  });
  it("Applies an `export *` tag when only the re-exported file is excluded", async () => {
    const result = await tester.lintFile(
      "src/export-star/component/useExcluded.ts",
      {
        jsdoc: {
          excludeSourcePatterns: ["src/export-star/excluded/client.ts"],
        },
      },
    );
    expect(result).toMatchInlineSnapshot(`
      Array [
        Object {
          "column": 10,
          "endColumn": 26,
          "endLine": 1,
          "line": 1,
          "message": "Cannot import a private export 'excludedFunction'",
          "messageId": "private",
          "ruleId": "import-access/jsdoc",
          "severity": 2,
        },
      ]
    `);
  });
  it("Applies an `export *` tag on a re-export from a package", async () => {
    const result = await tester.lintFile(
      "src/export-star/component/useExternal.ts",
    );
    expect(result).toMatchInlineSnapshot(`
      Array [
        Object {
          "column": 10,
          "endColumn": 13,
          "endLine": 1,
          "line": 1,
          "message": "Cannot import a private export 'foo'",
          "messageId": "private",
          "ruleId": "import-access/jsdoc",
          "severity": 2,
        },
      ]
    `);
  });
  it("Prefers a tagged `export *` in the imported module over one further down", async () => {
    const result = await tester.lintFile("src/export-star/component/useTwo.ts");
    expect(result).toMatchInlineSnapshot(`
      Array [
        Object {
          "column": 10,
          "endColumn": 21,
          "endLine": 1,
          "line": 1,
          "message": "Cannot import a private export 'twoFunction'",
          "messageId": "private",
          "ruleId": "import-access/jsdoc",
          "severity": 2,
        },
      ]
    `);
  });
  it("Applies an `export *` tag to an interface augmented through the re-exporting module", async () => {
    const result = await tester.lintFile(
      "src/export-star/component/useAug.ts",
      {
        jsdoc: {
          defaultImportability: "package",
        },
      },
    );
    expect(result).toEqual([]);
  });
  it("Keeps a tag further down the chain when a @public `export *` tag does not apply", async () => {
    const result = await tester.lintFile(
      "src/export-star/component/useOuter.ts",
    );
    expect(result).toMatchInlineSnapshot(`
      Array [
        Object {
          "column": 10,
          "endColumn": 11,
          "endLine": 1,
          "line": 1,
          "message": "Cannot import a package-private export 'c'",
          "messageId": "package",
          "ruleId": "import-access/jsdoc",
          "severity": 2,
        },
      ]
    `);
  });
  it("Keeps a tag further down the chain when a @private `export *` tag does not apply", async () => {
    const result = await tester.lintFile(
      "src/export-star/component/useOuterPrivate.ts",
    );
    expect(result).toMatchInlineSnapshot(`
      Array [
        Object {
          "column": 10,
          "endColumn": 11,
          "endLine": 1,
          "line": 1,
          "message": "Cannot import a package-private export 'c'",
          "messageId": "package",
          "ruleId": "import-access/jsdoc",
          "severity": 2,
        },
      ]
    `);
  });
});

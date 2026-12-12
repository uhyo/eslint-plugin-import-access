import * as parser from "@typescript-eslint/parser";
import { TSESLint } from "@typescript-eslint/utils";
import { readFile } from "fs/promises";
import path from "path";
import jsdocRule, { JSDocRuleOptions } from "../../rules/jsdoc";

const flatPlugin = {
  rules: {
    jsdoc: jsdocRule,
  },
};

/**
 * Strip version-dependent properties from lint messages so that
 * inline snapshots are consistent across ESLint 8, 9, and 10.
 * `nodeType` was deprecated in ESLint 9 and removed in ESLint 10.
 */
function normalizeLintMessages(
  messages: TSESLint.Linter.LintMessage[],
): TSESLint.Linter.LintMessage[] {
  return messages.map(({ nodeType, ...rest }) => rest) as TSESLint.Linter.LintMessage[];
}

interface ESLintTester {
  /**
   * Lint file in the project (relative to project root).
   */
  lintFile(
    filePath: string,
    rules?: Partial<{ jsdoc: Partial<JSDocRuleOptions> }>,
  ): Promise<TSESLint.Linter.LintMessage[]>;
}

class FlatESLintTester implements ESLintTester {
  #projectRoot: string;
  #linter: TSESLint.Linter;
  constructor(projectRoot: string) {
    this.#projectRoot = projectRoot;
    this.#linter = new TSESLint.Linter({
      cwd: this.#projectRoot,
      configType: "flat",
    });
  }
  async lintFile(
    filePath: string,
    rules?: Partial<{ jsdoc: Partial<JSDocRuleOptions> }>,
  ) {
    const fileAbsolutePath = path.join(this.#projectRoot, filePath);
    const code = await readFile(fileAbsolutePath, {
      encoding: "utf8",
    });

    return normalizeLintMessages(
      this.#linter.verify(
        code,
        {
          files: ["**/*.ts", "**/*.tsx"],
          languageOptions: {
            parser,
            parserOptions: {
              // When linting the same file multiple times with one tester interface,
              // the single run needs to be disabled for some reason.
              disallowAutomaticSingleRunInference: true,
              ecmaVersion: 2020,
              tsconfigRootDir: this.#projectRoot,
              projectService: true,
              sourceType: "module",
            },
          },
          plugins: {
            "import-access": flatPlugin,
          },
          rules: {
            "import-access/jsdoc": ["error", rules?.jsdoc ?? {}],
          },
        },
        {
          filename: fileAbsolutePath,
        },
      ),
    );
  }
}

class LegacyESLintTester implements ESLintTester {
  #projectRoot: string;
  #linter: TSESLint.Linter;
  constructor(projectRoot: string) {
    this.#projectRoot = projectRoot;
    this.#linter = new TSESLint.Linter({
      cwd: this.#projectRoot,
      configType: "eslintrc",
    });

    this.#linter.defineParser("@typescript-eslint/parser", parser as any);

    this.#linter.defineRule("import-access/jsdoc", jsdocRule as any);
  }
  async lintFile(
    filePath: string,
    rules?: Partial<{ jsdoc: Partial<JSDocRuleOptions> }>,
  ) {
    const fileAbsolutePath = path.join(this.#projectRoot, filePath);
    const code = await readFile(fileAbsolutePath, {
      encoding: "utf8",
    });

    return normalizeLintMessages(
      this.#linter.verify(
        code,
        {
          parser: "@typescript-eslint/parser",
          parserOptions: {
            // When linting the same file multiple times with one tester interface,
            // the single run needs to be disabled for some reason.
            disallowAutomaticSingleRunInference: true,
            ecmaVersion: 2020,
            tsconfigRootDir: this.#projectRoot,
            projectService: true,
            sourceType: "module",
          },
          rules: {
            "import-access/jsdoc": ["error", rules?.jsdoc ?? {}],
          },
        },
        {
          filename: fileAbsolutePath,
        },
      ),
    );
  }
}

const flatConfig = !!process.env.TEST_FLAT_CONFIG;
let cache: ESLintTester | undefined;
/**
 * get an ESLint instance for testing.
 */
export function getESLintTester(): ESLintTester {
  const projectRoot = path.resolve(__dirname, "project");
  if (flatConfig) {
    return (cache ||= new FlatESLintTester(projectRoot));
  } else {
    return (cache ||= new LegacyESLintTester(projectRoot));
  }
}

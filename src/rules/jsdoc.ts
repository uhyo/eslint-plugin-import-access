import { TSESLint, TSESTree } from "@typescript-eslint/utils";
import {
  Node,
  Program,
  StringLiteral,
  Symbol,
  isStringLiteral,
} from "typescript";
import { checkSymbolImportability } from "../core/checkSymbolmportability";
import { PackageOptions } from "../utils/isInPackage";

type MessageId =
  | "no-program"
  | "package"
  | "package:reexport"
  | "private"
  | "private:reexport";

export type JSDocRuleOptions = {
  /**
   * Whether importing a package-private exports from `index.ts` in a subdirectory.
   */
  indexLoophole: boolean;
  /**
   * Whether importing a package-private exports in a directory from a file of same name.
   */
  filenameLoophole: boolean;
  /**
   * Whether packages importability is restricted to public exports only or not.
   */
  defaultImportability: "public" | "package" | "private";
  /**
   * Whether to treat self-reference as internal or external.
   * When `external`, imports using the self-referencing feature of Node.js are
   * treated as imports from external packages, meaning that they bypass
   * the importability check.
   */
  treatSelfReferenceAs: "internal" | "external";
  /**
   * Array of glob patterns for source paths to exclude from the importability check.
   * Useful for excluding generated files or auto-generated type definitions.
   */
  excludeSourcePatterns?: string[];
  /**
   * Array of glob patterns that specify which directories should be treated as package boundaries.
   * By default, all directories are treated as package boundaries.
   * Use negation patterns (e.g., "!**\/_internal") to exclude certain directories from being package boundaries.
   * Example: ["**", "!**\/_internal"] treats all directories as packages except those named "_internal".
   */
  packageDirectory?: string[];
};

const jsdocRule: Omit<
  TSESLint.RuleModule<MessageId, [Partial<JSDocRuleOptions>?]>,
  "docs"
> = {
  meta: {
    type: "problem",
    docs: {
      description: "Prohibit importing private exports.",
      url: "TODO",
    },
    messages: {
      "no-program":
        "Type information is not available for this file. See https://typescript-eslint.io/getting-started/typed-linting/ for how to set this up.",
      package: "Cannot import a package-private export '{{ identifier }}'",
      "package:reexport":
        "Cannot re-export a package-private export '{{ identifier }}'",
      private: "Cannot import a private export '{{ identifier }}'",
      "private:reexport":
        "Cannot re-export a private export '{{ identifier }}'",
    },
    schema: [
      {
        type: "object",
        properties: {
          indexLoophole: {
            type: "boolean",
          },
          filenameLoophole: {
            type: "boolean",
          },
          defaultImportability: {
            type: "string",
            enum: ["public", "package", "private"],
          },
          treatSelfReferenceAs: {
            type: "string",
            enum: ["external", "internal"],
          },
          excludeSourcePatterns: {
            type: "array",
            items: {
              type: "string",
            },
          },
          packageDirectory: {
            type: "array",
            items: {
              type: "string",
            },
          },
        },
        additionalProperties: false,
      },
    ],
  },
  defaultOptions: [
    {
      indexLoophole: true,
      filenameLoophole: false,
      defaultImportability: "public",
      treatSelfReferenceAs: "external",
      excludeSourcePatterns: [],
      packageDirectory: undefined,
    },
  ],
  create(context) {
    const { options, sourceCode } = context;
    const { parserServices } = sourceCode;
    if (!parserServices) {
      return {};
    }
    const {
      indexLoophole,
      filenameLoophole,
      defaultImportability,
      treatSelfReferenceAs,
      excludeSourcePatterns,
      packageDirectory,
    } = jsDocRuleDefaultOptions(options[0]);

    const packageOptions: PackageOptions = {
      indexLoophole,
      filenameLoophole,
      defaultImportability,
      treatSelfReferenceAs,
      excludeSourcePatterns,
      packageDirectory,
      projectDirectory: parserServices.program?.getCurrentDirectory(),
    };

    return {
      ImportSpecifier(node) {
        const sourceFilename = context.filename;
        if (!sourceFilename) {
          return;
        }

        if (parserServices.program == null) {
          context.report({
            node,
            messageId: "no-program",
          });
          return;
        }

        const checker = parserServices.program.getTypeChecker();

        if (parserServices.esTreeNodeToTSNodeMap == null) {
          throw new Error(
            "This rule requires the parser to provide the esTreeNodeToTSNodeMap in parserServices",
          );
        }

        const tsNode = parserServices.esTreeNodeToTSNodeMap.get(node);

        const symbol = checker.getSymbolAtLocation(tsNode.name);
        if (symbol) {
          const moduleSpecifier = tsNode.parent.parent.parent.moduleSpecifier;
          if (!isStringLiteral(moduleSpecifier)) {
            // Should not happen (as of TS 5.1)
            return;
          }

          checkSymbol(
            context,
            packageOptions,
            parserServices.program,
            node,
            tsNode,
            moduleSpecifier,
            symbol,
          );
        }
      },
      ImportDefaultSpecifier(node) {
        const sourceFilename = context.filename;
        if (!sourceFilename) {
          return;
        }

        if (parserServices.program == null) {
          context.report({
            node,
            messageId: "no-program",
          });
          return;
        }

        const checker = parserServices.program.getTypeChecker();

        if (parserServices.esTreeNodeToTSNodeMap == null) {
          throw new Error(
            "This rule requires the parser to provide the esTreeNodeToTSNodeMap in parserServices",
          );
        }

        const tsNode = parserServices.esTreeNodeToTSNodeMap.get(node);
        if (!tsNode.name) {
          return;
        }
        const symbol = checker.getSymbolAtLocation(tsNode.name);
        if (symbol) {
          const moduleSpecifier = tsNode.parent.moduleSpecifier;
          if (!isStringLiteral(moduleSpecifier)) {
            // Should not happen (as of TS 5.1)
            return;
          }

          checkSymbol(
            context,
            packageOptions,
            parserServices.program,
            node,
            tsNode,
            moduleSpecifier,
            symbol,
          );
        }
      },
      ImportNamespaceSpecifier(node) {
        const sourceFilename = context.filename;
        if (!sourceFilename) {
          return;
        }

        if (parserServices.program == null) {
          context.report({
            node,
            messageId: "no-program",
          });
          return;
        }

        const checker = parserServices.program.getTypeChecker();

        if (parserServices.esTreeNodeToTSNodeMap == null) {
          throw new Error(
            "This rule requires the parser to provide the esTreeNodeToTSNodeMap in parserServices",
          );
        }

        const tsNode = parserServices.esTreeNodeToTSNodeMap.get(node);
        const moduleSpecifier = tsNode.parent.parent.moduleSpecifier;
        if (!isStringLiteral(moduleSpecifier)) {
          return;
        }
        const moduleSymbol = checker.getSymbolAtLocation(moduleSpecifier);
        if (!moduleSymbol) {
          return;
        }

        // `import * as ns from "..."` does not name the imported exports,
        // so check each `ns.member` access instead.
        for (const variable of sourceCode.getDeclaredVariables(node)) {
          for (const reference of variable.references) {
            for (const member of getNamespaceMembers(reference.identifier)) {
              // Look the member up in the module's exports (rather than
              // resolving the access) so that JSDoc on re-exports is respected.
              const exsy = checker.tryGetMemberInModuleExports(
                member.name,
                moduleSymbol,
              );
              if (exsy) {
                checkExportedSymbol(
                  context,
                  packageOptions,
                  parserServices.program,
                  member.node,
                  tsNode,
                  moduleSpecifier,
                  exsy,
                );
              }
            }
          }
        }
      },
      ExportSpecifier(node) {
        const sourceFilename = context.filename;
        if (!sourceFilename) {
          return;
        }

        if (parserServices.program == null) {
          context.report({
            node,
            messageId: "no-program",
          });
          return;
        }

        const checker = parserServices.program.getTypeChecker();

        if (parserServices.esTreeNodeToTSNodeMap == null) {
          throw new Error(
            "This rule requires the parser to provide the esTreeNodeToTSNodeMap in parserServices",
          );
        }

        const tsNode = parserServices.esTreeNodeToTSNodeMap.get(node);

        const symbol = checker.getSymbolAtLocation(tsNode.name);
        if (symbol) {
          const moduleSpecifier = tsNode.parent.parent.moduleSpecifier;
          if (!moduleSpecifier || !isStringLiteral(moduleSpecifier)) {
            return;
          }

          checkSymbol(
            context,
            packageOptions,
            parserServices.program,
            node,
            tsNode,
            moduleSpecifier,
            symbol,
            true,
          );
        }
      },
    };
  },
};

export default jsdocRule;

export function jsDocRuleDefaultOptions(
  options: Partial<JSDocRuleOptions> | undefined,
): JSDocRuleOptions {
  const {
    indexLoophole = true,
    filenameLoophole = false,
    defaultImportability = "public",
    treatSelfReferenceAs = "external",
    excludeSourcePatterns = [],
    packageDirectory = undefined,
  } = options || {};
  return {
    indexLoophole,
    filenameLoophole,
    defaultImportability,
    treatSelfReferenceAs,
    excludeSourcePatterns,
    packageDirectory,
  };
}

function checkSymbol(
  context: Readonly<TSESLint.RuleContext<MessageId, unknown[]>>,
  packageOptions: PackageOptions,
  program: Program,
  originalNode: TSESTree.Node,
  tsNode: Node,
  moduleSpecifier: StringLiteral,
  symbol: Symbol,
  reexport = false,
) {
  const checker = program.getTypeChecker();
  const exsy = checker.getImmediateAliasedSymbol(symbol);
  if (!exsy) {
    return;
  }
  checkExportedSymbol(
    context,
    packageOptions,
    program,
    originalNode,
    tsNode,
    moduleSpecifier,
    exsy,
    reexport,
  );
}

/**
 * Checks an exported symbol of the imported module and reports it if it
 * cannot be imported from the current file.
 */
function checkExportedSymbol(
  context: Readonly<TSESLint.RuleContext<MessageId, unknown[]>>,
  packageOptions: PackageOptions,
  program: Program,
  originalNode: TSESTree.Node,
  tsNode: Node,
  moduleSpecifier: StringLiteral,
  exsy: Symbol,
  reexport = false,
) {
  const checkResult = checkSymbolImportability(
    packageOptions,
    program,
    tsNode.getSourceFile().fileName,
    moduleSpecifier.text,
    exsy,
    program.getTypeChecker().getSymbolAtLocation(moduleSpecifier),
  );
  switch (checkResult) {
    case "package": {
      context.report({
        node: originalNode,
        messageId: reexport ? "package:reexport" : "package",
        data: {
          identifier: exsy.name,
        },
      });
      break;
    }
    case "private": {
      context.report({
        node: originalNode,
        messageId: reexport ? "private:reexport" : "private",
        data: {
          identifier: exsy.name,
        },
      });
      break;
    }
  }
}

type NamespaceMember = {
  /**
   * Node to report on.
   */
  node: TSESTree.Node;
  /**
   * Name of the accessed export.
   */
  name: string;
};

/**
 * Returns the members of a namespace import that a reference accesses:
 *
 * - `ns.member`, `ns["member"]`, `ns!.member`, `(ns as T).member`
 * - the type `ns.Member`
 * - `<ns.Member />`
 * - `const { member } = ns` and `({ member } = ns)`
 */
function getNamespaceMembers(
  identifier: TSESTree.Identifier | TSESTree.JSXIdentifier,
): NamespaceMember[] {
  const parent = identifier.parent;
  if (parent?.type === "TSQualifiedName" && parent.left === identifier) {
    return [{ node: parent.right, name: parent.right.name }];
  }
  if (parent?.type === "JSXMemberExpression" && parent.object === identifier) {
    return [{ node: parent.property, name: parent.property.name }];
  }

  // Look through `ns!`, `ns as T` and `ns satisfies T`.
  let expression: TSESTree.Node = identifier;
  while (
    (expression.parent?.type === "TSNonNullExpression" ||
      expression.parent?.type === "TSAsExpression" ||
      expression.parent?.type === "TSSatisfiesExpression") &&
    expression.parent.expression === expression
  ) {
    expression = expression.parent;
  }
  const container = expression.parent;

  if (
    container?.type === "MemberExpression" &&
    container.object === expression
  ) {
    const name = getStaticKeyName(container.property, container.computed);
    return name === undefined ? [] : [{ node: container.property, name }];
  }
  if (
    container?.type === "VariableDeclarator" &&
    container.init === expression &&
    container.id.type === "ObjectPattern"
  ) {
    return getObjectPatternMembers(container.id);
  }
  if (
    container?.type === "AssignmentExpression" &&
    container.right === expression &&
    container.left.type === "ObjectPattern"
  ) {
    return getObjectPatternMembers(container.left);
  }
  return [];
}

function getObjectPatternMembers(
  pattern: TSESTree.ObjectPattern,
): NamespaceMember[] {
  const result: NamespaceMember[] = [];
  for (const property of pattern.properties) {
    if (property.type !== "Property") {
      // TODO: a rest element (`...rest`) takes every remaining export.
      continue;
    }
    const name = getStaticKeyName(property.key, property.computed);
    if (name !== undefined) {
      result.push({ node: property.key, name });
    }
  }
  return result;
}

/**
 * Returns the name of a property key that is known statically
 * (`member` or `["member"]`).
 */
function getStaticKeyName(
  key: TSESTree.Node,
  computed: boolean,
): string | undefined {
  if (!computed && key.type === "Identifier") {
    return key.name;
  }
  if (key.type === "Literal" && typeof key.value === "string") {
    return key.value;
  }
  if (
    key.type === "TemplateLiteral" &&
    key.expressions.length === 0 &&
    key.quasis.length === 1
  ) {
    return key.quasis[0].value.cooked ?? undefined;
  }
  return undefined;
}

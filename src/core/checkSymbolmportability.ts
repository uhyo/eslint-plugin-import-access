import { minimatch } from "minimatch";
import path from "path";
import {
  ExportDeclaration,
  Program,
  Symbol,
  TypeChecker,
  isExportDeclaration,
  isSourceFile,
} from "typescript";
import { assertNever } from "../utils/assertNever";
import { concatArrays } from "../utils/concatArrays";
import { findExportedDeclaration } from "../utils/findExportableDeclaration";
import {
  findAccessOfJsDocs,
  getAccessOfJsDocs,
} from "../utils/getAccessOfJsDocs";
import { Tag, getJSDocTags } from "../utils/getJSDocTags";
import { PackageOptions, isInPackage } from "../utils/isInPackage";
import { lookupPackageJson } from "./lookupPackageJson";

/**
 * Result of checking a symbol.
 * A non-undefined return value means an error
 */
export type CheckSymbolResult = "package" | "private" | undefined;

export function checkSymbolImportability(
  packageOptions: PackageOptions,
  program: Program,
  importerFilename: string,
  moduleSpecifier: string,
  exportedSymbol: Symbol,
  /**
   * Symbol of the imported module, used to find JSDoc on `export * from`.
   */
  moduleSymbol?: Symbol,
): CheckSymbolResult {
  const rawDecl = exportedSymbol.declarations?.[0];
  if (!rawDecl) {
    return;
  }
  const decl = findExportedDeclaration(rawDecl);
  if (!decl) {
    return;
  }

  // Get the actual file name of the exported declaration
  const exporterFilename = decl.getSourceFile().fileName;

  // Check if moduleSpecifier or exporter file path matches any of the excludeSourcePatterns
  if (packageOptions.excludeSourcePatterns?.length) {
    for (const pattern of packageOptions.excludeSourcePatterns) {
      // Check actual file path
      // Get relative path from the project root
      const projectPath = program.getCurrentDirectory();
      const relativePath = path.relative(projectPath, exporterFilename);

      // Check if the file path matches the pattern
      if (minimatch(relativePath, pattern, { dot: true })) {
        // Skip importability check for this source
        return;
      }
    }
  }

  // If declaration is from external module, treat as importable
  if (program.isSourceFileFromExternalLibrary(decl.getSourceFile())) {
    return;
  }

  if (
    packageOptions.treatSelfReferenceAs === "external" &&
    possibleSubpathImportFromPackage.test(moduleSpecifier)
  ) {
    // Check whether this import is the result of a self-reference.
    const lookupResult = lookupPackageJson(importerFilename);
    if (lookupResult !== null) {
      if (
        checkIfImportIsSelfReference(
          moduleSpecifier,
          lookupResult.packageJson.name,
        )
      ) {
        // This is a self-reference, so treat as external.
        return;
      }
    }
  }

  const checker = program.getTypeChecker();

  // `export * from` does not create export symbols of its own, so its JSDoc
  // is looked up separately. Like JSDoc on `export { ... } from`, it takes
  // precedence over the JSDoc of the exported declaration.
  const exportStar =
    moduleSymbol &&
    findExportStarWithAccess(checker, moduleSymbol, exportedSymbol);
  const accessDecl = exportStar?.declaration ?? decl;

  // found an export declaration
  const jsDocs = concatArrays<Tag>(
    exportStar?.tags,
    exportedSymbol.getJsDocTags(checker).map((tag) => ({
      name: tag.name,
      text: tag.text?.[0].text || "",
    })),
    getJSDocTags(decl),
  );
  if (!jsDocs) {
    switch (packageOptions.defaultImportability) {
      case "public":
        return;
      case "private":
        return "private";
      case "package": {
        const inPackage = isInPackage(
          importerFilename,
          accessDecl.getSourceFile().fileName,
          packageOptions,
        );
        return inPackage ? undefined : "package";
      }
    }
  }
  const access = getAccessOfJsDocs(jsDocs, packageOptions.defaultImportability);
  if (access === "public") {
    // no restriction
    return;
  }
  if (access === "private") {
    // no import of private stuff! (why is this exported?)
    return "private";
  }
  if (access !== "package") {
    assertNever(access);
  }
  // for package-exports, check relation of this and that files
  const inPackage = isInPackage(
    importerFilename,
    accessDecl.getSourceFile().fileName,
    packageOptions,
  );
  return inPackage ? undefined : "package";
}

/**
 * Finds the `export * from` declaration through which `moduleSymbol` exports
 * `exportedSymbol` and whose JSDoc has an access tag.
 * When `export *` declarations are chained, the one closest to the module wins.
 */
function findExportStarWithAccess(
  checker: TypeChecker,
  moduleSymbol: Symbol,
  exportedSymbol: Symbol,
  visited = new Set<Symbol>(),
): { declaration: ExportDeclaration; tags: Tag[] } | undefined {
  if (visited.has(moduleSymbol)) {
    return;
  }
  visited.add(moduleSymbol);
  const sourceFile = moduleSymbol.valueDeclaration;
  if (
    !sourceFile ||
    !isSourceFile(sourceFile) ||
    // declared or re-exported by name in this module, not through `export *`
    exportedSymbol.declarations?.[0]?.getSourceFile() === sourceFile
  ) {
    return;
  }
  for (const statement of sourceFile.statements) {
    if (
      !isExportDeclaration(statement) ||
      statement.exportClause ||
      !statement.moduleSpecifier
    ) {
      continue;
    }
    const starModuleSymbol = checker.getSymbolAtLocation(
      statement.moduleSpecifier,
    );
    if (
      !starModuleSymbol ||
      !checker.getExportsOfModule(starModuleSymbol).includes(exportedSymbol)
    ) {
      continue;
    }
    const tags = getJSDocTags(statement);
    if (tags && findAccessOfJsDocs(tags) !== undefined) {
      return { declaration: statement, tags };
    }
    const inner = findExportStarWithAccess(
      checker,
      starModuleSymbol,
      exportedSymbol,
      visited,
    );
    if (inner) {
      return inner;
    }
  }
  return;
}

const possibleSubpathImportFromPackage =
  /^(?![./\\])([^/\\]*)(?:$|[/\\][^/\\])/;

const checkIfImportIsSelfReference = (
  moduleSpecifier: string,
  packageName: string,
) => {
  const importIsDefaultModule = moduleSpecifier === packageName;
  const importIsSubModule = moduleSpecifier.startsWith(`${packageName}/`);
  return importIsDefaultModule || importIsSubModule;
};

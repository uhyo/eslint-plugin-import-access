import { minimatch } from "minimatch";
import path from "path";
import {
  ExportDeclaration,
  Program,
  StringLiteral,
  Symbol,
  TypeChecker,
  isExportDeclaration,
  isSourceFile,
  isStringLiteral,
} from "typescript";
import { assertNever } from "../utils/assertNever";
import { concatArrays } from "../utils/concatArrays";
import { findExportedDeclaration } from "../utils/findExportableDeclaration";
import {
  JSDocAccess,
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
  return checkImportability(
    packageOptions,
    program,
    importerFilename,
    moduleSpecifier,
    exportedSymbol,
    moduleSymbol,
    new Set(),
  );
}

function checkImportability(
  packageOptions: PackageOptions,
  program: Program,
  importerFilename: string,
  moduleSpecifier: string,
  exportedSymbol: Symbol,
  moduleSymbol: Symbol | undefined,
  visitedModules: Set<Symbol>,
): CheckSymbolResult {
  const rawDecl = exportedSymbol.declarations?.[0];
  if (!rawDecl) {
    return;
  }
  const decl = findExportedDeclaration(rawDecl);
  if (!decl) {
    return;
  }

  // `export * from` does not create export symbols of its own, so its JSDoc
  // is looked up separately. Like JSDoc on `export { ... } from`, it takes
  // precedence over the JSDoc of the exported declaration, and the checks
  // below then apply to the re-exporting file.
  const exportStar =
    moduleSymbol &&
    findExportStarWithAccess(
      packageOptions,
      program,
      moduleSymbol,
      exportedSymbol,
      visitedModules,
    );
  const accessDecl = exportStar?.declaration ?? decl;

  // Get the actual file name of the exported declaration
  const exporterFilename = accessDecl.getSourceFile().fileName;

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
  if (program.isSourceFileFromExternalLibrary(accessDecl.getSourceFile())) {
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
 *
 * A tag on an `export *` in `moduleSymbol` itself wins over tags further down
 * the chain; among several in the same module, the most restrictive one wins.
 * The tag is only honoured if the re-exporting file could itself import the
 * symbol through that `export *`, so that it cannot make a restricted export
 * importable; otherwise tags further down the chain are used.
 */
function findExportStarWithAccess(
  packageOptions: PackageOptions,
  program: Program,
  moduleSymbol: Symbol,
  exportedSymbol: Symbol,
  visitedModules: Set<Symbol>,
): { declaration: ExportDeclaration; tags: Tag[] } | undefined {
  if (visitedModules.has(moduleSymbol)) {
    return;
  }
  visitedModules.add(moduleSymbol);
  const sourceFile = moduleSymbol.valueDeclaration;
  if (
    !sourceFile ||
    !isSourceFile(sourceFile) ||
    // declared or re-exported by name in this module, not through `export *`
    exportedSymbol.declarations?.[0]?.getSourceFile() === sourceFile
  ) {
    return;
  }
  const checker = program.getTypeChecker();

  const exportStars: {
    declaration: ExportDeclaration;
    moduleSpecifier: StringLiteral;
    starModuleSymbol: Symbol;
  }[] = [];
  for (const statement of sourceFile.statements) {
    if (
      !isExportDeclaration(statement) ||
      statement.exportClause ||
      !statement.moduleSpecifier ||
      !isStringLiteral(statement.moduleSpecifier)
    ) {
      continue;
    }
    const starModuleSymbol = checker.getSymbolAtLocation(
      statement.moduleSpecifier,
    );
    if (
      starModuleSymbol &&
      isExportedFrom(checker, starModuleSymbol, exportedSymbol)
    ) {
      exportStars.push({
        declaration: statement,
        moduleSpecifier: statement.moduleSpecifier,
        starModuleSymbol,
      });
    }
  }

  let tagged:
    | {
        declaration: ExportDeclaration;
        moduleSpecifier: StringLiteral;
        starModuleSymbol: Symbol;
        tags: Tag[];
        access: JSDocAccess;
      }
    | undefined;
  for (const exportStar of exportStars) {
    const tags = getJSDocTags(exportStar.declaration);
    const access = tags && findAccessOfJsDocs(tags);
    if (
      tags &&
      access &&
      (!tagged || restrictiveness[access] > restrictiveness[tagged.access])
    ) {
      tagged = { ...exportStar, tags, access };
    }
  }
  if (tagged) {
    const reexportResult = checkImportability(
      packageOptions,
      program,
      sourceFile.fileName,
      tagged.moduleSpecifier.text,
      exportedSymbol,
      tagged.starModuleSymbol,
      new Set(visitedModules),
    );
    if (reexportResult === undefined) {
      return { declaration: tagged.declaration, tags: tagged.tags };
    }
    // The re-exporting file may not import it, so its tag does not apply.
    // Keep looking for tags further down the chain.
  }

  for (const exportStar of exportStars) {
    const inner = findExportStarWithAccess(
      packageOptions,
      program,
      exportStar.starModuleSymbol,
      exportedSymbol,
      visitedModules,
    );
    if (inner) {
      return inner;
    }
  }
  return;
}

const restrictiveness: Record<JSDocAccess, number> = {
  public: 0,
  package: 1,
  private: 2,
};

/**
 * Checks whether `moduleSymbol` exports `exportedSymbol`. Symbols are matched
 * by name and a shared declaration rather than by identity, because a module
 * augmentation gives the importer a merged symbol.
 */
function isExportedFrom(
  checker: TypeChecker,
  moduleSymbol: Symbol,
  exportedSymbol: Symbol,
): boolean {
  const member = checker.tryGetMemberInModuleExports(
    exportedSymbol.name,
    moduleSymbol,
  );
  if (!member) {
    return false;
  }
  return (
    member === exportedSymbol ||
    !!member.declarations?.some((declaration) =>
      exportedSymbol.declarations?.includes(declaration),
    )
  );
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

import { Tag } from "./getJSDocTags";

export type JSDocAccess = "public" | "package" | "private";

/**
 * Get access for given JSDoc.
 */
export function getAccessOfJsDocs(
  tags: readonly Tag[],
  defaultImportability: JSDocAccess,
): JSDocAccess {
  return findAccessOfJsDocs(tags) ?? defaultImportability;
}

/**
 * Get access for given JSDoc, or undefined if it has no access tag.
 */
export function findAccessOfJsDocs(
  tags: readonly Tag[],
): JSDocAccess | undefined {
  for (const tag of tags) {
    const tagName = tag.name;
    if (tagName === "package") {
      // @package
      return "package";
    }
    if (tagName === "private") {
      // @private
      return "private";
    }
    if (tagName === "public") {
      // @public
      return "public";
    }
    if (tagName === "access") {
      // @access
      const text = tag.text;
      if (text === "package") {
        // @access package
        return "package";
      }
      if (text === "private") {
        // @access private
        return "private";
      }
      if (text === "public") {
        // @access public
        return "public";
      }
    }
  }
  return undefined;
}

import * as Foo from "./sub/foo";

console.log(Foo.publicVar, Foo.packageVar, Foo.privateVar);

export const value: Foo.PackageType = "";

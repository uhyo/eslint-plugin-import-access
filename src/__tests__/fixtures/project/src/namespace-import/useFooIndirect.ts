import * as Foo from "./sub/foo";

console.log(Foo["packageVar"], Foo!.privateVar, (Foo as typeof Foo).packageVar);

const { publicVar, packageVar, privateVar: renamed } = Foo;

console.log(publicVar, packageVar, renamed);

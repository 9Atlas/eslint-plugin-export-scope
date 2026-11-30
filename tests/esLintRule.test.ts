import { describe, test } from "vitest";
import { moduleResolution, withTempProject } from "./tempProject";

test("folder scope default", async () => {
  await withTempProject(
    {
      "src/common/.scope.ts": `export default "*";`,
      "src/common/public.ts": `export const public = "";`,
      "src/common/sub/private.ts": `export const private = "";`,
      "src/outside/consumer.ts": `import { public } from "../common/public";`,
      "src/outside/control.ts": `import { private } from "../common/sub/private";`,
    },
    async ({ expectLintErr }) => {
      await expectLintErr("src/outside/consumer.ts", []);
      await expectLintErr("src/outside/control.ts", ["private"]);
    },
  );
});

test("folder scope exceptions", async () => {
  await withTempProject(
    {
      "src/common/.scope.ts": `export default "."; export const exceptions = ["src/exception"];`,
      "src/common/private.ts": `export const private = "";`,
      "src/exception/index.ts": `import { private } from "../common/private";`,
      "src/outside/index.ts": `import { private } from "../common/private";`,
    },
    async ({ expectLintErr }) => {
      await expectLintErr("src/exception/index.ts", []);
      await expectLintErr("src/outside/index.ts", ["private"]);
    },
  );
});

test("parent .scope.default.ts", async () => {
  await withTempProject(
    {
      "src/common/.scope.default.ts": `export default "*";`,
      "src/common/public.ts": `export const public = "";`,
      "src/common/sub/inheritedPublic.ts": `export const inheritedPublic = "";`,
      "src/outside/consumer.ts": `
      import { public } from "../common/public";
      import { inheritedPublic } from "../common/sub/inheritedPublic";
      `,

      "src/common/overriden/.scope.ts": `export default ".";`,
      "src/common/overriden/private.ts": `export const private = "";`,
      "src/outside/control.ts": `import { private } from "../common/overriden/private";`,
    },
    async ({ expectLintErr }) => {
      await expectLintErr("src/outside/consumer.ts", []);
      await expectLintErr("src/outside/control.ts", ["private"]);
    },
  );
});

test("ancestor .scope.default.ts", async () => {
  await withTempProject(
    {
      ".scope.default.ts": `export default "*";`,
      "src/common/public.ts": `export const public = "";`,
      "src/common/sub/inheritedPublic.ts": `export const inheritedPublic = "";`,
      "src/outside/consumer.ts": `
      import { public } from "../common/public";
      import { inheritedPublic } from "../common/sub/inheritedPublic";
      `,

      "src/common/overriden/private.ts": `
        /** @scope . */
        export const private = "";
      `,
      "src/outside/control.ts": `import { private } from "../common/overriden/private";`,
    },
    async ({ expectLintErr }) => {
      await expectLintErr("src/outside/consumer.ts", []);
      await expectLintErr("src/outside/control.ts", ["private"]);
    },
  );
});

test("abstract class with direct export should respect @scope annotation", async () => {
  await withTempProject(
    {
      "src/private/module.ts": `
        /** @scope . */
        export abstract class AbstractClass {
          public abstract foobar: string;
        }

        /** @scope . */
        export class PrivateClass {
          public foobar = "foobar";
        }

        /** @scope * */
        export class PublicClass {
          public foobar = "foobar";
        }
      `,

      "src/outside/consumer.ts": `
        import { AbstractClass, PrivateClass, PublicClass } from "../private/module";
      `,
    },
    async ({ expectLintErr }) => {
      await expectLintErr("src/outside/consumer.ts", ["AbstractClass", "PrivateClass"]);
    },
  );
});

describe("exceptions in .scope.default.ts are respected regardless of the presence of the default export", () => {
  test("consumer in another directory", async () => {
    await withTempProject(
      {
        "src/common/.scope.default.ts": `export const exceptions = ['src/outside1/consumer.ts'];`,
        "src/common/restricted.ts": `export const restricted = "";`,
        "src/outside1/consumer.ts": `import { restricted } from "../common/restricted";`,
        "src/outside2/control.ts": `import { restricted } from "../common/restricted";`,
      },
      async ({ expectLintErr }) => {
        await expectLintErr("src/outside1/consumer.ts", []);
        await expectLintErr("src/outside2/control.ts", ["restricted"]);
      },
    );
  });

  test("consumer in the same directory", async () => {
    await withTempProject(
      {
        "src/common/.scope.default.ts": `export const exceptions = ['src/common/consumer.ts'];`,
        "src/common/sub/restricted.ts": `export const restricted = "";`,
        "src/common/consumer.ts": `import { restricted } from "./sub/restricted";`,
        "src/outside2/control.ts": `import { restricted } from "../common/sub/restricted";`,
      },
      async ({ expectLintErr }) => {
        await expectLintErr("src/common/consumer.ts", []);
        await expectLintErr("src/outside2/control.ts", ["restricted"]);
      },
    );
  });
});

test("cross-package exception (monorepo scenario)", async () => {
  await withTempProject(
    {
      "src/package-a/.scope.default.ts": `export const exceptions = ['../package-b/consumer.ts'];`,
      "src/package-a/restricted.ts": `export const restricted = "";`,

      "src/package-b/consumer.ts": `import { restricted } from "../package-a/restricted";`,
      "src/package-c/control.ts": `import { restricted } from "../package-a/restricted";`,
    },
    async ({ expectLintErr }) => {
      await expectLintErr("src/package-b/consumer.ts", []);
      await expectLintErr("src/package-c/control.ts", ["restricted"]);
    },
  );
});

test("relative paths in scope files resolve from the scope file at any depth", async () => {
  await withTempProject(
    {
      "src/feature/internal/.scope.default.ts": `export default "..";`,
      "src/feature/internal/top.ts": `export const top = "";`,
      "src/feature/internal/sub/sub.ts": `export const sub = "";`,
      "src/feature/consumer.ts": `
      import { top } from "./internal/top";
      import { sub } from "./internal/sub/sub";
      `,

      "src/lib/.scope.default.ts": `export const exceptions = ["../tools"];`,
      "src/lib/deep/deepLib.ts": `export const deepLib = "";`,
      "src/lib/other/privateLib.ts": `export const privateLib = "";`,
      "src/lib/sibling/consumer.ts": `import { privateLib } from "../other/privateLib";`,
      "src/tools/consumer.ts": `import { deepLib } from "../lib/deep/deepLib";`,

      "src/ui/.scope.default.ts": `export const exceptions = ["../shared"];`,
      "src/ui/button/button.ts": `export const button = "";`,
      "src/ui/shared/lookalike.ts": `import { button } from "../button/button";`,
      "src/shared/consumer.ts": `import { button } from "../ui/button/button";`,

      "src/lib/widget/index.ts": `export const widgetLib = "";`,
      "src/lib/consumer.ts": `import { widgetLib } from "./widget";`,

      "src/dot/.scope.default.ts": `export default ".";`,
      "src/dot/a/deep/x.ts": `export const x = "";`,
      "src/dot/b/consumer.ts": `import { x } from "../a/deep/x";`,

      "src/pkg/.scope.ts": `export const exceptions = ["../app"];`,
      "src/pkg/widget/index.ts": `export const widget = "";`,
      "src/app/consumer.ts": `import { widget } from "../pkg/widget";`,

      "src/kit/.scope.ts": `export default ".";`,
      "src/kit/card/index.ts": `export const card = "";`,
      "src/kit/consumer.ts": `import { card } from "./card";`,
    },
    async ({ expectLintErr }) => {
      await expectLintErr("src/feature/consumer.ts", []);
      await expectLintErr("src/tools/consumer.ts", []);
      // a scope file without a default export keeps the file's own default
      await expectLintErr("src/lib/sibling/consumer.ts", ["privateLib"]);
      await expectLintErr("src/lib/consumer.ts", []);
      await expectLintErr("src/dot/b/consumer.ts", []);
      await expectLintErr("src/shared/consumer.ts", []);
      await expectLintErr("src/ui/shared/lookalike.ts", ["button"]);
      await expectLintErr("src/app/consumer.ts", []);
      await expectLintErr("src/kit/consumer.ts", []);
    },
  );
});

test("tsconfig paths aliases (TS 6 replacement for baseUrl)", async () => {
  await withTempProject(
    {
      "tsconfig.json": `{
        "compilerOptions": {
          "module": "ESNext",
          "moduleResolution": "${moduleResolution}",
          "allowJs": true,
          "paths": { "@/*": ["./src/*"] }
        },
        "include": ["src/**/*"]
      }`,
      "src/common/.scope.ts": `export default ".";`,
      "src/common/private.ts": `export const private = "";`,
      "src/common/sub/consumer.ts": `import { private } from "@/common/private";`,
      "src/outside/control.ts": `import { private } from "@/common/private";`,
    },
    async ({ expectLintErr }) => {
      await expectLintErr("src/common/sub/consumer.ts", []);
      await expectLintErr("src/outside/control.ts", ["private"]);
    },
  );
});

test("lints paths .scope files", async () => {
  await withTempProject(
    {
      ".scope.ts": `
        export const exceptions = ['invalidPath1.ts', 'invalidPath2.ts'];
        
        export default 'invalid path';
      `,
    },
    async ({ expectLintFullErr, root }) => {
      await expectLintFullErr(".scope.ts", [
        `Invalid scope path: "${root}/invalidPath1.ts"`,
        `Invalid scope path: "${root}/invalidPath2.ts"`,
        "Only parent dirs are allowed for @scope and @scopeDefault",
      ]);
    },
  );
});

test("lints JSDoc paths", async () => {
  await withTempProject(
    {
      "src/public.ts": `
        /**
         * @scope src/invalidDir
         * @scopeDefault invalidPath.ts
         */
        export const public = '';
      `,
    },
    async ({ expectLintFullErr }) => {
      await expectLintFullErr("src/public.ts", [
        "Only parent dirs are allowed for @scope and @scopeDefault",
        "Only parent dirs are allowed for @scope and @scopeDefault",
      ]);
    },
  );
});

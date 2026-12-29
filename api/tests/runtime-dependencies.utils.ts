import { globSync, readFileSync } from "node:fs";

const RUNTIME_FILES = "{src,services,lib,db,utils,prompts,schemas}/**/*.ts";
const PACKAGE_IMPORT = /^(?:import|export)\s(?!type\s)(?:[^;"']*?\sfrom\s+)?"((?!\.|node:)[^"]+)"/gm;

const packageName = (specifier: string) =>
  specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/");

export const runtimePackages = () => [
  ...new Set(
    globSync(RUNTIME_FILES).flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(PACKAGE_IMPORT)].map(([, specifier]) => packageName(specifier!)),
    ),
  ),
];

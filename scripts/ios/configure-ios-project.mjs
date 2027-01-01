#!/usr/bin/env node
/**
 * Idempotently configures the Tauri-generated iOS/iPadOS Xcode project:
 *  - Info.plist: display name, version/build, Files app sharing, iPadOS multitasking,
 *    photo library usage description, iPhone & iPad orientations, .excalidraw / .excalidrawlib
 *    document types and exported UTIs.
 *  - project.yml (if present): iOS 15.0 deployment target & Universal (iPhone + iPad) family.
 *  - project.pbxproj (if present): iOS 15.0 deployment target & TARGETED_DEVICE_FAMILY = "1,2".
 *
 * Zero external dependencies (Node built-ins only).
 *
 * Usage:
 *   node scripts/ios/configure-ios-project.mjs
 *   node scripts/ios/configure-ios-project.mjs --plist /path/to/Info.plist
 *   node scripts/ios/configure-ios-project.mjs --apple-dir src-tauri/gen/apple
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_APPLE_DIR = path.resolve(process.cwd(), "src-tauri", "gen", "apple");
const IOS_DEPLOYMENT_TARGET = "15.0";
const TARGETED_DEVICE_FAMILY = "1,2";

function parseArgs(argv) {
  const args = {
    plist: null,
    appleDir: null,
    projectYml: null,
    pbxproj: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--plist" && i + 1 < argv.length) {
      args.plist = path.resolve(argv[++i]);
    } else if (token.startsWith("--plist=")) {
      args.plist = path.resolve(token.slice("--plist=".length));
    } else if (token === "--apple-dir" && i + 1 < argv.length) {
      args.appleDir = path.resolve(argv[++i]);
    } else if (token.startsWith("--apple-dir=")) {
      args.appleDir = path.resolve(token.slice("--apple-dir=".length));
    } else if (token === "--project-yml" && i + 1 < argv.length) {
      args.projectYml = path.resolve(argv[++i]);
    } else if (token.startsWith("--project-yml=")) {
      args.projectYml = path.resolve(token.slice("--project-yml=".length));
    } else if (token === "--pbxproj" && i + 1 < argv.length) {
      args.pbxproj = path.resolve(argv[++i]);
    } else if (token.startsWith("--pbxproj=")) {
      args.pbxproj = path.resolve(token.slice("--pbxproj=".length));
    } else if (token === "--help" || token === "-h") {
      console.log(
        "Usage: node scripts/ios/configure-ios-project.mjs [--plist <path>] [--apple-dir <dir>] [--project-yml <path>] [--pbxproj <path>]",
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${token}`);
    }
  }

  return args;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function unescapeXml(str) {
  return String(str)
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function serializePlistValue(value, indentLevel) {
  const indent = "\t".repeat(indentLevel);
  const childIndent = "\t".repeat(indentLevel + 1);

  if (typeof value === "boolean") {
    return value ? "<true/>" : "<false/>";
  }
  if (typeof value === "string") {
    return `<string>${escapeXml(value)}</string>`;
  }
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? `<integer>${value}</integer>`
      : `<real>${value}</real>`;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return "<array/>";
    }
    const items = value
      .map((item) => `${childIndent}${serializePlistValue(item, indentLevel + 1)}`)
      .join("\n");
    return `<array>\n${items}\n${indent}</array>`;
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value);
    if (entries.length === 0) {
      return "<dict/>";
    }
    const lines = entries
      .map(([k, v]) => {
        const renderedVal = serializePlistValue(v, indentLevel + 1);
        return `${childIndent}<key>${escapeXml(k)}</key>\n${childIndent}${renderedVal}`;
      })
      .join("\n");
    return `<dict>\n${lines}\n${indent}</dict>`;
  }
  throw new Error(`Unsupported plist value type: ${typeof value}`);
}

/**
 * Tokenizes XML tags/comments while preserving exact character offsets.
 */
function scanXmlTokens(xml, startOffset = 0) {
  const tokens = [];
  const tokenRe = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[\s\S]*?>|<(\/)?([A-Za-z0-9_.:-]+)(?:\s[^<>]*?)?(\/)?>/g;
  tokenRe.lastIndex = startOffset;
  let match;
  while ((match = tokenRe.exec(xml)) !== null) {
    const raw = match[0];
    const start = match.index;
    const end = start + raw.length;
    if (
      raw.startsWith("<!--") ||
      raw.startsWith("<![CDATA[") ||
      raw.startsWith("<?") ||
      raw.startsWith("<!DOCTYPE")
    ) {
      tokens.push({ kind: "meta", raw, start, end });
    } else if (match[1] === "/") {
      tokens.push({ kind: "close", name: match[2], raw, start, end });
    } else if (match[3] === "/") {
      tokens.push({ kind: "self", name: match[2], raw, start, end });
    } else {
      tokens.push({ kind: "open", name: match[2], raw, start, end });
    }
  }
  return tokens;
}

/**
 * Locates the root <dict>...</dict> inside <plist> and returns its bounds and
 * top-level key/value entry ranges.
 */
function parseRootPlistDict(xml) {
  // Expand self-closing root <dict/> inside <plist> so patching works on empty plists.
  let normalized = xml;
  const tokensInitial = scanXmlTokens(normalized);
  let insidePlist = false;
  for (const tok of tokensInitial) {
    if (tok.kind === "open" && tok.name === "plist") {
      insidePlist = true;
      continue;
    }
    if (insidePlist && tok.kind === "self" && tok.name === "dict") {
      normalized =
        normalized.slice(0, tok.start) +
        "<dict>\n</dict>" +
        normalized.slice(tok.end);
      break;
    }
    if (insidePlist && tok.kind === "open" && tok.name === "dict") {
      break;
    }
  }

  const tokens = scanXmlTokens(normalized);
  let plistOpen = false;
  let rootDictOpenIdx = -1;
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok.kind === "open" && tok.name === "plist") {
      plistOpen = true;
      continue;
    }
    if (plistOpen && tok.kind === "open" && tok.name === "dict") {
      rootDictOpenIdx = i;
      break;
    }
  }

  if (rootDictOpenIdx === -1) {
    throw new Error("Invalid Info.plist: could not find root <dict> inside <plist>");
  }

  const entries = [];
  let depth = 0;
  let rootDictCloseToken = null;

  for (let i = rootDictOpenIdx + 1; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok.kind === "meta") {
      continue;
    }

    if (depth === 0 && tok.kind === "close" && tok.name === "dict") {
      rootDictCloseToken = tok;
      break;
    }

    if (depth === 0 && tok.kind === "open" && tok.name === "key") {
      // Find matching </key>
      let keyCloseIdx = -1;
      for (let j = i + 1; j < tokens.length; j += 1) {
        if (tokens[j].kind === "close" && tokens[j].name === "key") {
          keyCloseIdx = j;
          break;
        }
      }
      if (keyCloseIdx === -1) {
        throw new Error("Malformed Info.plist: unclosed <key> element");
      }
      const keyName = unescapeXml(
        normalized.slice(tok.end, tokens[keyCloseIdx].start).trim(),
      );

      // Find the value element immediately following </key>
      let valStartIdx = keyCloseIdx + 1;
      while (valStartIdx < tokens.length && tokens[valStartIdx].kind === "meta") {
        valStartIdx += 1;
      }
      if (valStartIdx >= tokens.length) {
        throw new Error(`Malformed Info.plist: missing value for key "${keyName}"`);
      }

      const valOpenTok = tokens[valStartIdx];
      let valEndIdx = valStartIdx;
      if (valOpenTok.kind === "self") {
        valEndIdx = valStartIdx;
      } else if (valOpenTok.kind === "open") {
        let valDepth = 1;
        let k = valStartIdx + 1;
        while (k < tokens.length && valDepth > 0) {
          if (tokens[k].kind === "open") {
            valDepth += 1;
          } else if (tokens[k].kind === "close") {
            valDepth -= 1;
          }
          if (valDepth === 0) {
            valEndIdx = k;
            break;
          }
          k += 1;
        }
        if (valDepth !== 0) {
          throw new Error(
            `Malformed Info.plist: unclosed <${valOpenTok.name}> for key "${keyName}"`,
          );
        }
      } else {
        throw new Error(
          `Malformed Info.plist: unexpected closing tag </${valOpenTok.name}> for key "${keyName}"`,
        );
      }

      entries.push({
        key: keyName,
        start: tok.start,
        end: tokens[valEndIdx].end,
      });

      i = valEndIdx;
      continue;
    }

    if (tok.kind === "open") {
      depth += 1;
    } else if (tok.kind === "close") {
      depth -= 1;
    }
  }

  if (!rootDictCloseToken) {
    throw new Error("Invalid Info.plist: unclosed root <dict>");
  }

  return {
    xml: normalized,
    rootDictOpenToken: tokens[rootDictOpenIdx],
    rootDictCloseToken,
    entries,
  };
}

function buildDesiredPlistEntries({ appVersion, buildNumber }) {
  return [
    ["CFBundleDisplayName", "Excalidraw"],
    ["CFBundleShortVersionString", appVersion],
    ["CFBundleVersion", buildNumber],
    ["UIFileSharingEnabled", true],
    ["LSSupportsOpeningDocumentsInPlace", true],
    ["UIRequiresFullScreen", false],
    ["ITSAppUsesNonExemptEncryption", false],
    [
      "NSPhotoLibraryAddUsageDescription",
      "Excalidraw needs permission to save exported images to your Photo Library.",
    ],
    [
      "UISupportedInterfaceOrientations",
      [
        "UIInterfaceOrientationPortrait",
        "UIInterfaceOrientationLandscapeLeft",
        "UIInterfaceOrientationLandscapeRight",
      ],
    ],
    [
      "UISupportedInterfaceOrientations~ipad",
      [
        "UIInterfaceOrientationPortrait",
        "UIInterfaceOrientationPortraitUpsideDown",
        "UIInterfaceOrientationLandscapeLeft",
        "UIInterfaceOrientationLandscapeRight",
      ],
    ],
    [
      "CFBundleDocumentTypes",
      [
        {
          CFBundleTypeName: "Excalidraw Drawing",
          CFBundleTypeRole: "Editor",
          LSHandlerRank: "Owner",
          LSItemContentTypes: ["com.excalidraw.document"],
        },
        {
          CFBundleTypeName: "Excalidraw Library",
          CFBundleTypeRole: "Editor",
          LSHandlerRank: "Owner",
          LSItemContentTypes: ["com.excalidraw.library"],
        },
      ],
    ],
    [
      "UTExportedTypeDeclarations",
      [
        {
          UTTypeIdentifier: "com.excalidraw.document",
          UTTypeDescription: "Excalidraw Drawing",
          UTTypeConformsTo: ["public.json", "public.data", "public.content"],
          UTTypeTagSpecification: {
            "public.filename-extension": ["excalidraw"],
            "public.mime-type": ["application/vnd.excalidraw+json"],
          },
        },
        {
          UTTypeIdentifier: "com.excalidraw.library",
          UTTypeDescription: "Excalidraw Library",
          UTTypeConformsTo: ["public.json", "public.data"],
          UTTypeTagSpecification: {
            "public.filename-extension": ["excalidrawlib"],
          },
        },
      ],
    ],
  ];
}

export function patchInfoPlistXml(xmlInput, { appVersion, buildNumber }) {
  const { xml, rootDictCloseToken, entries } = parseRootPlistDict(xmlInput);
  const desired = buildDesiredPlistEntries({ appVersion, buildNumber });

  const entriesByKey = new Map();
  for (const entry of entries) {
    if (!entriesByKey.has(entry.key)) {
      entriesByKey.set(entry.key, []);
    }
    entriesByKey.get(entry.key).push(entry);
  }

  const edits = [];
  const toAppend = [];

  for (const [key, value] of desired) {
    const renderedValue = serializePlistValue(value, 1);
    const renderedBlock = `<key>${escapeXml(key)}</key>\n\t${renderedValue}`;
    const existing = entriesByKey.get(key);

    if (existing && existing.length > 0) {
      // Replace the first occurrence in place
      edits.push({
        start: existing[0].start,
        end: existing[0].end,
        replacement: renderedBlock,
      });
      // Remove any duplicate occurrences of the same key
      for (let idx = 1; idx < existing.length; idx += 1) {
        let removeStart = existing[idx].start;
        while (
          removeStart > 0 &&
          (xml[removeStart - 1] === "\t" || xml[removeStart - 1] === " ")
        ) {
          removeStart -= 1;
        }
        let removeEnd = existing[idx].end;
        if (xml[removeEnd] === "\r" && xml[removeEnd + 1] === "\n") {
          removeEnd += 2;
        } else if (xml[removeEnd] === "\n") {
          removeEnd += 1;
        }
        edits.push({ start: removeStart, end: removeEnd, replacement: "" });
      }
    } else {
      toAppend.push(`\t${renderedBlock}`);
    }
  }

  if (toAppend.length > 0) {
    const beforeClose = xml.slice(0, rootDictCloseToken.start);
    const needsLeadingNewline =
      beforeClose.length > 0 && !beforeClose.endsWith("\n");
    const insertion = `${needsLeadingNewline ? "\n" : ""}${toAppend.join("\n")}\n`;
    edits.push({
      start: rootDictCloseToken.start,
      end: rootDictCloseToken.start,
      replacement: insertion,
    });
  }

  // Apply edits from end to start so offsets stay valid
  edits.sort((a, b) => b.start - a.start);
  let output = xml;
  for (const edit of edits) {
    output =
      output.slice(0, edit.start) + edit.replacement + output.slice(edit.end);
  }

  if (!output.endsWith("\n")) {
    output += "\n";
  }

  // Sanity-check that the patched plist still parses cleanly
  parseRootPlistDict(output);

  return output;
}

export function patchProjectYml(ymlInput, { appVersion, buildNumber }) {
  let out = ymlInput;

  // 1. Ensure deploymentTarget -> iOS: "15.0"
  if (/^([ \t]*deploymentTarget:[ \t]*\r?\n)([ \t]*)iOS:[ \t]*[^\r\n#]+/m.test(out)) {
    out = out.replace(
      /^([ \t]*deploymentTarget:[ \t]*\r?\n)([ \t]*)iOS:[ \t]*[^\r\n#]+/m,
      `$1$2iOS: "${IOS_DEPLOYMENT_TARGET}"`,
    );
  } else if (/^([ \t]*)options:[ \t]*$/m.test(out)) {
    out = out.replace(/^([ \t]*)options:[ \t]*$/m, (match, indent) => {
      return `${match}\n${indent}  deploymentTarget:\n${indent}    iOS: "${IOS_DEPLOYMENT_TARGET}"`;
    });
  }

  // 2. Update existing IPHONEOS_DEPLOYMENT_TARGET / TARGETED_DEVICE_FAMILY / versions
  const hasDeploymentTargetSetting = /^[ \t]*IPHONEOS_DEPLOYMENT_TARGET:[ \t]*/m.test(out);
  if (hasDeploymentTargetSetting) {
    out = out.replace(
      /^([ \t]*IPHONEOS_DEPLOYMENT_TARGET:[ \t]*)[^\r\n#]+/gm,
      `$1"${IOS_DEPLOYMENT_TARGET}"`,
    );
  }

  const hasDeviceFamilySetting = /^[ \t]*TARGETED_DEVICE_FAMILY:[ \t]*/m.test(out);
  if (hasDeviceFamilySetting) {
    out = out.replace(
      /^([ \t]*TARGETED_DEVICE_FAMILY:[ \t]*)[^\r\n#]+/gm,
      `$1"${TARGETED_DEVICE_FAMILY}"`,
    );
  }

  if (/^[ \t]*MARKETING_VERSION:[ \t]*/m.test(out)) {
    out = out.replace(
      /^([ \t]*MARKETING_VERSION:[ \t]*)[^\r\n#]+/gm,
      `$1"${appVersion}"`,
    );
  }

  if (/^[ \t]*CURRENT_PROJECT_VERSION:[ \t]*/m.test(out)) {
    out = out.replace(
      /^([ \t]*CURRENT_PROJECT_VERSION:[ \t]*)[^\r\n#]+/gm,
      `$1"${buildNumber}"`,
    );
  }

  // 3. Insert missing settings into the first `base:` settings block if present
  const missingBaseSettings = [];
  if (!hasDeploymentTargetSetting) {
    missingBaseSettings.push(`IPHONEOS_DEPLOYMENT_TARGET: "${IOS_DEPLOYMENT_TARGET}"`);
  }
  if (!hasDeviceFamilySetting) {
    missingBaseSettings.push(`TARGETED_DEVICE_FAMILY: "${TARGETED_DEVICE_FAMILY}"`);
  }

  if (missingBaseSettings.length > 0 && /^([ \t]*)base:[ \t]*$/m.test(out)) {
    out = out.replace(/^([ \t]*)base:[ \t]*$/m, (match, indent) => {
      const additions = missingBaseSettings
        .map((line) => `${indent}  ${line}`)
        .join("\n");
      return `${match}\n${additions}`;
    });
  }

  return out;
}

export function patchPbxproj(pbxInput, { appVersion, buildNumber }) {
  let out = pbxInput;

  const hasDeploymentTarget = /\bIPHONEOS_DEPLOYMENT_TARGET\s*=/.test(out);
  if (hasDeploymentTarget) {
    out = out.replace(
      /(\bIPHONEOS_DEPLOYMENT_TARGET\s*=\s*)[^;]+;/g,
      `$1${IOS_DEPLOYMENT_TARGET};`,
    );
  }

  const hasDeviceFamily = /\bTARGETED_DEVICE_FAMILY\s*=/.test(out);
  if (hasDeviceFamily) {
    out = out.replace(
      /(\bTARGETED_DEVICE_FAMILY\s*=\s*)[^;]+;/g,
      `$1"${TARGETED_DEVICE_FAMILY}";`,
    );
  }

  if (/\bMARKETING_VERSION\s*=/.test(out)) {
    out = out.replace(
      /(\bMARKETING_VERSION\s*=\s*)[^;]+;/g,
      `$1${appVersion};`,
    );
  }

  if (/\bCURRENT_PROJECT_VERSION\s*=/.test(out)) {
    out = out.replace(
      /(\bCURRENT_PROJECT_VERSION\s*=\s*)[^;]+;/g,
      `$1${buildNumber};`,
    );
  }

  const additions = [];
  if (!hasDeploymentTarget) {
    additions.push(`IPHONEOS_DEPLOYMENT_TARGET = ${IOS_DEPLOYMENT_TARGET};`);
  }
  if (!hasDeviceFamily) {
    additions.push(`TARGETED_DEVICE_FAMILY = "${TARGETED_DEVICE_FAMILY}";`);
  }

  if (additions.length > 0) {
    out = out.replace(
      /^([ \t]*)(PRODUCT_BUNDLE_IDENTIFIER\s*=\s*[^;]+;)/gm,
      (match, indent) => {
        const extra = additions.map((line) => `${indent}${line}`).join("\n");
        return `${match}\n${extra}`;
      },
    );
  }

  return out;
}

function walkFiles(dir, results = []) {
  if (!fs.existsSync(dir)) {
    return results;
  }
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (
        entry.name === "build" ||
        entry.name === "DerivedData" ||
        entry.name === "Pods" ||
        entry.name === ".git"
      ) {
        continue;
      }
      walkFiles(fullPath, results);
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

function findInfoPlists(appleDir) {
  const files = walkFiles(appleDir).filter((filePath) => {
    const base = path.basename(filePath);
    const normalized = filePath.replace(/\\/g, "/");
    return (
      base.endsWith("Info.plist") &&
      !normalized.includes(".xcodeproj/") &&
      !normalized.includes(".xcworkspace/")
    );
  });

  // Prefer *_iOS* Info.plist files when present
  const iosPlists = files.filter((p) =>
    p.replace(/\\/g, "/").toLowerCase().includes("_ios/"),
  );
  return iosPlists.length > 0 ? iosPlists : files;
}

function findPbxprojFiles(appleDir) {
  return walkFiles(appleDir).filter(
    (filePath) => path.basename(filePath) === "project.pbxproj",
  );
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const appVersion = process.env.IOS_APP_VERSION || "0.1.0";
  const buildNumber = process.env.IOS_BUILD_NUMBER || "1";
  const versionInfo = { appVersion, buildNumber };

  const appleDir = args.appleDir || DEFAULT_APPLE_DIR;

  const plistPaths = args.plist ? [args.plist] : findInfoPlists(appleDir);
  if (plistPaths.length === 0) {
    throw new Error(
      `No Info.plist found under ${appleDir}. Run \`tauri ios init\` first or pass --plist <path>.`,
    );
  }

  for (const plistPath of plistPaths) {
    if (!fs.existsSync(plistPath)) {
      throw new Error(`Info.plist not found: ${plistPath}`);
    }
    const before = fs.readFileSync(plistPath, "utf8");
    const after = patchInfoPlistXml(before, versionInfo);
    fs.writeFileSync(plistPath, after, "utf8");
    console.log(
      `[configure-ios-project] Patched Info.plist (${appVersion} / ${buildNumber}): ${plistPath}`,
    );
  }

  // Only auto-discover project.yml / project.pbxproj when not in --plist-only dry-run mode
  // (unless explicitly specified via --apple-dir, --project-yml, or --pbxproj).
  const shouldScanProjectFiles = !args.plist || Boolean(args.appleDir);

  const projectYmlPaths = [];
  if (args.projectYml) {
    projectYmlPaths.push(args.projectYml);
  } else if (shouldScanProjectFiles) {
    const candidate = path.join(appleDir, "project.yml");
    if (fs.existsSync(candidate)) {
      projectYmlPaths.push(candidate);
    }
  }

  for (const ymlPath of projectYmlPaths) {
    if (!fs.existsSync(ymlPath)) {
      throw new Error(`project.yml not found: ${ymlPath}`);
    }
    const before = fs.readFileSync(ymlPath, "utf8");
    const after = patchProjectYml(before, versionInfo);
    fs.writeFileSync(ymlPath, after, "utf8");
    console.log(`[configure-ios-project] Patched project.yml: ${ymlPath}`);
  }

  const pbxprojPaths = [];
  if (args.pbxproj) {
    pbxprojPaths.push(args.pbxproj);
  } else if (shouldScanProjectFiles) {
    pbxprojPaths.push(...findPbxprojFiles(appleDir));
  }

  for (const pbxPath of pbxprojPaths) {
    if (!fs.existsSync(pbxPath)) {
      throw new Error(`project.pbxproj not found: ${pbxPath}`);
    }
    const before = fs.readFileSync(pbxPath, "utf8");
    const after = patchPbxproj(before, versionInfo);
    fs.writeFileSync(pbxPath, after, "utf8");
    console.log(`[configure-ios-project] Patched project.pbxproj: ${pbxPath}`);
  }
}

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  try {
    main();
  } catch (err) {
    console.error(`[configure-ios-project] Error: ${err.message}`);
    process.exit(1);
  }
}

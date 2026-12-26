import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getCensus, getComponentDetails, getStyleInventory, getStyleguide, utilityByRootToken } from "@/lib/styleguide";
import { PROJECT_NAME } from "@/lib/project";
import { getAllDocs, headingSlug } from "@/lib/system";

/**
 * The element inspector's data feed: token names with their authored chains
 * and Tailwind utilities (from the same parser the styleguide renders from),
 * the shared component inventory, the pattern inventory, and the shared UI
 * rules.
 *
 * Two inventories, two edges, each checkable from a path. A component is
 * shared when its file sits in one of the three component directories
 * (`getComponentInventory`). A pattern is a class some rule styles in a
 * stylesheet the census scans: every `.css` file under app/, components/ and
 * the other scanned directories (`getStyleInventory`). Neither widens the
 * other, so a pin can name both: the O card is a pattern inside a page no
 * component covers.
 *
 * It lives under /system ON PURPOSE. Everything here beyond the token names
 * derives from the record (component-patterns.md), and /system is where the
 * record's gate already stands: proxy.ts covers every address under /system, so this
 * route is open at localhost in dev, public only under an explicit SYSTEM_GATE=off, and
 * otherwise behind the password. The overlay degrades to stylesheet-derived
 * token names when this route is unreachable.
 *
 * THE EDGE GATE IS THE ONLY ONE THAT REACHES A ROUTE HANDLER. Route handlers
 * sit outside the layout tree, so a gate wired INSIDE the app — a layout's
 * notFound(), a page-level env check — never runs for this file: /system
 * renders as closed while this route keeps answering with the record's
 * derived data. proxy.ts runs before routing, on every address a router
 * could read as /system, which is why it covers both. Swapping it for an
 * in-app gate means gating every route handler under /system too, this one
 * included.
 */

export const dynamic = "force-static";

interface UiRule {
  title: string;
  body: string;
  /** Deep link to this exact rule on the rendered doc page. */
  url: string;
}

/** Repo-relative path (for a session to open) and its rendered page. */
const PATTERNS_DOC = "implementation/component-patterns.md";

/** The styleguide's components page, which anchors every shared component's
 *  entry at its name (`id={detail.name}`), so `#<Name>` lands on it. A route,
 *  not a doc: it always exists, and there is no file behind it to open. */
const COMPONENTS_PAGE = "/system/styleguide/components";

/** This route's own path. The doc that declares it is the inspector's own,
 *  which describes the instrument, never the page it is pinned on. */
const FEED = "/system/inspector.json";

/** The feature docs that declare the routes they describe, each route a
 *  path (`/`, `/plants/[id]`); prose in the field (`any page + ?inspect`) is
 *  not one. The overlay matches them against the page it is pinned on. */
function getPageDocs() {
  return getAllDocs()
    .filter((d) => d.dir === "features" && !d.routes.includes(FEED))
    .map((d) => ({
      title: d.title,
      path: d.sourcePath,
      url: `/system/docs/${d.relPath}`,
      routes: d.routes.filter((r) => /^\/\S*$/.test(r)),
    }))
    .filter((d) => d.routes.length);
}

/** True when a doc exists under this project's `docs/`. Load-bearing for the
 *  export: `/system/docs/<path>` is statically generated with dynamicParams
 *  off, so a pointer at an absent file is a hard 404 rather than a graceful
 *  miss. The template ships without `component-patterns.md`, so pointers are
 *  derived from what is actually present instead of hardcoded — the same
 *  derived-never-authored law the rest of the surface follows. */
function docExists(relPath: string): boolean {
  return fs.existsSync(path.join(process.cwd(), "docs", relPath));
}

/** The H2 rules of component-patterns.md, title + prose (fences dropped). */
function getUiRules(): UiRule[] {
  const p = path.join(process.cwd(), "docs", PATTERNS_DOC);
  if (!fs.existsSync(p)) return [];
  const text = fs
    .readFileSync(p, "utf-8")
    .replace(/^---[\s\S]*?---\s*/, "")
    .replace(/```[\s\S]*?```/g, "");
  return text
    .split(/^## /m)
    .slice(1)
    .map((chunk) => {
      const [rawTitle, ...rest] = chunk.split("\n");
      const heading = rawTitle.trim();
      const body = rest.join(" ").replace(/\s+/g, " ").replace(/\*\*/g, "").trim();
      return {
        // Backticks are markup in the source; the rendered heading has none.
        title: heading.replace(/`/g, ""),
        body: body.replace(/`/g, ""),
        url: `/system/docs/${PATTERNS_DOC}#${headingSlug(heading)}`,
      };
    })
    .filter((s) => s.title && s.body);
}

export async function GET() {
  const styleguide = getStyleguide();
  const utilities = utilityByRootToken();

  const tokens = styleguide.root.flatMap((section) =>
    section.tokens.map((t) => ({
      name: t.name,
      raw: t.raw,
      utility: utilities.get(t.name) ?? null,
      // Resolved per theme by the same parse; `dark` is null when it does
      // not flip.
      light: t.light,
      dark: t.dark,
    }))
  );
  // The @theme layer, each name with the :root token it reads: how a
  // utility class an element wears (`bg-brand-main`) names its token, and
  // how a rule that writes a theme name (`var(--text-2xs)`) is read.
  const theme = styleguide.theme.flatMap((section) =>
    section.tokens.map((t) => ({
      name: t.name,
      raw: t.raw,
      target: t.target === t.name ? null : t.target,
      light: t.light,
      dark: t.dark,
    }))
  );

  // Full details, not just the inventory: docblock (the component's one-home
  // "why") and its @when / @whenNot, the static class signature that
  // identifies server components, variant maps, callsites and siblings. All
  // derived from component source. Beside them, whose each one is, from the
  // census the styleguide labels with, and where its entry is.
  const census = getCensus().components;
  const components = getComponentDetails().map((c) => ({
    ...c,
    reach: census.get(c.name) ?? "none",
    url: `${COMPONENTS_PAGE}#${c.name}`,
  }));

  return NextResponse.json({
    project: PROJECT_NAME,
    tokens,
    theme,
    components,
    // Every rule in the project's stylesheets, with the classes they style
    // grouped into patterns: the selectors pre-read for `Element.matches`,
    // the comments directly above, the declarations as written, each with
    // its file and line.
    styles: getStyleInventory(),
    uiRules: getUiRules(),
    // Where a missing rule would be written. The panel's "none recorded"
    // nudge links here, so the gap is one click from being filled. Empty
    // when the doc is absent, and the panel drops the link rather than
    // offering a 404.
    uiRulesDocUrl: docExists(PATTERNS_DOC) ? `/system/docs/${PATTERNS_DOC}` : "",
    // Pointers to where you'd go to understand what you PINNED. `path` is
    // repo-relative, for a session that wants to open the file; `url` is the
    // rendered page, for the human reading the panel. A route that is not a
    // doc (the styleguide) carries no path and always exists.
    //
    // Deliberately NOT here: the inspector's own feature doc. The other
    // pointers are about the subject; that one is about the instrument, it
    // answers a question nobody has while pinned on a button, and it rode
    // into every copied context block where a session had no use for it.
    docs: [
      ...(docExists(PATTERNS_DOC)
        ? [
            {
              label: "Shared UI rules",
              path: `docs/${PATTERNS_DOC}`,
              url: `/system/docs/${PATTERNS_DOC}`,
            },
          ]
        : []),
      { label: "The live styleguide", path: null, url: COMPONENTS_PAGE },
    ],
    pageDocs: getPageDocs(),
    // Where a pair's contrast is fixed: the Colors page measures every text
    // rung on every ground, both themes.
    ladderUrl: "/system/styleguide",
  });
}

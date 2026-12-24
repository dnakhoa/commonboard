// Light, dark, or whatever the device uses. The choice lives in this browser's localStorage, and
// a small script in the page's head applies it before anything paints, so a page never flashes.

export type ThemeChoice = "light" | "dark" | "system";

export const THEME_KEY = "commonboard:theme";

/**
 * Runs in the head, before paint: puts "dark" on the html element when it should be dark. It stays
 * listening, so an open page follows the device as it turns dark for the night, and a choice made
 * in another tab.
 */
export const THEME_SCRIPT = `(function(){try{var m=matchMedia("(prefers-color-scheme: dark)");var d=document.documentElement.classList;var a=function(){var c=localStorage.getItem("${THEME_KEY}");d.toggle("dark",c==="dark"||(c!=="light"&&m.matches))};a();m.addEventListener("change",a);addEventListener("storage",function(e){if(e.key==="${THEME_KEY}"||e.key===null)a()});addEventListener("beforeprint",function(){d.remove("dark")});addEventListener("afterprint",a)}catch(e){}})()`;

export function readTheme(): ThemeChoice {
  const stored = window.localStorage.getItem(THEME_KEY);
  return stored === "light" || stored === "dark" ? stored : "system";
}

/** Saves `choice` and applies it now. */
export function applyTheme(choice: ThemeChoice) {
  if (choice === "system") window.localStorage.removeItem(THEME_KEY);
  else window.localStorage.setItem(THEME_KEY, choice);
  const dark = choice === "dark" || (choice === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

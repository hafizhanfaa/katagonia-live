const BROWSERS: [RegExp, string][] = [
  [/Edg\w*\/(\d+)/, "Edge"], [/OPR\/(\d+)/, "Opera"], [/SamsungBrowser\/(\d+)/, "Samsung Internet"],
  [/(?:Firefox|FxiOS)\/(\d+)/, "Firefox"], [/(?:Chrome|CriOS)\/(\d+)/, "Chrome"], [/Version\/(\d+).*Safari/, "Safari"],
];
const SYSTEMS: [RegExp, string][] = [
  [/iPhone|iPad/, "iOS"], [/Android/, "Android"], [/Windows/, "Windows"], [/CrOS/, "ChromeOS"], [/Mac OS X/, "macOS"], [/Linux/, "Linux"],
];

/** Misalnya "Chrome 140, Windows". */
export function browserName(userAgent: string): string {
  const browser = BROWSERS.flatMap(([find, name]) => { const m = find.exec(userAgent); return m ? [`${name} ${m[1]}`] : []; })[0];
  const system = SYSTEMS.find(([find]) => find.test(userAgent))?.[1];
  return [browser, system].filter(Boolean).join(", ");
}
